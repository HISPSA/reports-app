// Identify the dynamic daily-capture template, not an OU level or a dataset name.
// Never execute this template in a reporting iframe.
export const isDynamicDdcReport = (html) =>
    typeof html === 'string' &&
    html.includes('buildCUSTOMHtmlTable') &&
    html.includes('deleteUnnessessaryDayColumns') &&
    html.includes('selectedDataSetId')

const nameOf = (item) => item.displayName || item.name || item.id
const comboFields =
    'id,name,displayName,categoryOptionCombos[id,name,displayName]'
const elementFields = `id,name,displayName,categoryCombo[${comboFields}]`
const metadataFields = [
    'id,name,displayName',
    `dataSetElements[categoryCombo[${comboFields}],dataElement[${elementFields}]]`,
    `sections[id,name,displayName,sortOrder,dataElements[${elementFields}],greyedFields[dataElement[id],categoryOptionCombo[id]]]`,
].join(',')

const dayOf = (combo) => {
    const match = (combo.name || combo.displayName || '').match(
        /^(?:day\s*)?0?([1-9]|[12]\d|3[01])$/i
    )
    return match ? Number(match[1]) : null
}

export const createDdcLayout = (metadata, period) => {
    if (!/^\d{4}(0[1-9]|1[0-2])$/.test(period)) {
        throw new Error('DDC reports require a monthly period.')
    }
    const days = new Date(
        Date.UTC(Number(period.slice(0, 4)), Number(period.slice(4)), 0)
    ).getUTCDate()
    const elements = new Map(
        (metadata.dataSetElements || []).map((item) => [
            item.dataElement.id,
            item,
        ])
    )
    const sections = [...(metadata.sections || [])].sort(
        (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)
    )
    if (!sections.length) {
        throw new Error('The DDC dataset has no report sections.')
    }

    return sections.flatMap((section) => {
        const groups = new Map()
        ;(section.dataElements || []).forEach((sectionElement) => {
            const item = elements.get(sectionElement.id)
            const element = item?.dataElement || sectionElement
            const combo = item?.categoryCombo || element.categoryCombo
            if (!combo?.categoryOptionCombos?.length) {
                throw new Error(
                    `Missing report category metadata for ${nameOf(element)}.`
                )
            }
            if (!groups.has(combo.id)) {
                const columns = [...combo.categoryOptionCombos]
                    .filter(
                        (column) =>
                            dayOf(column) === null || dayOf(column) <= days
                    )
                    .sort((a, b) =>
                        (a.name || nameOf(a)).localeCompare(
                            b.name || nameOf(b),
                            undefined,
                            { numeric: true }
                        )
                    )
                groups.set(combo.id, {
                    title: `${nameOf(section)} ${nameOf(combo)}`,
                    columns,
                    elements: [],
                    disabled: new Set(
                        (section.greyedFields || []).map(
                            (field) =>
                                `${field.dataElement.id}.${field.categoryOptionCombo.id}`
                        )
                    ),
                })
            }
            groups.get(combo.id).elements.push(element)
        })
        return [...groups.values()]
    })
}

export const buildDdcTables = (layout, values = new Map()) =>
    layout.map((table) => ({
        title: table.title,
        headers: [
            { column: 'Data element' },
            ...table.columns.map((column) => ({ column: nameOf(column) })),
        ],
        rows: table.elements.map((element) => [
            nameOf(element),
            ...table.columns.map((column) => {
                const key = `${element.id}.${column.id}`
                return table.disabled.has(key) ? '' : values.get(key) ?? ''
            }),
        ]),
    }))

const activeFilters = (filters = {}) =>
    Object.entries(filters)
        .map(([dimension, items]) => [
            dimension,
            (Array.isArray(items)
                ? items
                : String(items || '').split(';')
            ).filter(Boolean),
        ])
        .filter(([, items]) => items.length)

const getAggregatedValues = async (api, options, layout) => {
    const ids = [
        ...new Set(
            layout.flatMap((table) =>
                table.elements.map((element) => element.id)
            )
        ),
    ]
    const values = new Map()
    // Bound URL length and load per batch, never one request per cell.
    for (let offset = 0; offset < ids.length; offset += 100) {
        // d2.Api repeats array-valued filters, but not dimensions.
        const url = `analytics?dimension=dx:${ids
            .slice(offset, offset + 100)
            .join(';')}&dimension=co`
        const grid = await api.get(url, {
            filter: [
                `pe:${options.period}`,
                `ou:${options.orgUnit}`,
                ...activeFilters({
                    ...options.dataSetDimensions,
                    ...options.orgUnitGroupsOptions,
                }).map(([id, items]) => `${id}:${items.join(';')}`),
            ],
            skipMeta: true,
        })
        const indexes = ['dx', 'co', 'value'].map((name) =>
            grid.headers?.findIndex((header) => header.name === name)
        )
        if (
            indexes.some((index) => index === undefined || index < 0) ||
            !Array.isArray(grid.rows)
        ) {
            throw new Error(
                'The DDC analytics response is not a valid report grid.'
            )
        }
        grid.rows.forEach((row) => {
            const key = `${row[indexes[0]]}.${row[indexes[1]]}`
            if (values.has(key)) {
                throw new Error(
                    'The DDC analytics response contains duplicate report cells.'
                )
            }
            values.set(key, row[indexes[2]])
        })
    }
    return values
}

const getCapturedValues = async (api, options) => {
    const groupFilters = activeFilters(options.orgUnitGroupsOptions)
    if (groupFilters.length) {
        const unit = await api.get(`organisationUnits/${options.orgUnit}`, {
            fields: 'organisationUnitGroups[id]',
        })
        const memberships = new Set(
            (unit.organisationUnitGroups || []).map((group) => group.id)
        )
        if (
            !groupFilters.every(([, ids]) =>
                ids.some((id) => memberships.has(id))
            )
        ) {
            return new Map()
        }
    }
    const payload = await api.get('dataValueSets', {
        dataSet: options.dataSet.id,
        orgUnit: options.orgUnit,
        period: options.period,
        children: false,
    })
    if (!Array.isArray(payload.dataValues)) {
        throw new Error('The DDC captured-value response is invalid.')
    }
    const records = payload.dataValues.filter(
        (value) =>
            !value.deleted &&
            (value.orgUnit || payload.orgUnit) === options.orgUnit &&
            (value.period || payload.period) === options.period
    )
    const categoryFilters = activeFilters(options.dataSetDimensions)
    const memberships = new Map()
    if (categoryFilters.length) {
        const comboIds = [
            ...new Set(
                records
                    .flatMap((value) => [
                        value.categoryOptionCombo,
                        value.attributeOptionCombo,
                    ])
                    .filter(Boolean)
            ),
        ]
        for (let offset = 0; offset < comboIds.length; offset += 100) {
            const response = await api.get('categoryOptionCombos', {
                filter: `id:in:[${comboIds
                    .slice(offset, offset + 100)
                    .join(',')}]`,
                fields: 'id,categoryOptions[id,categoryOptionGroups[id]]',
                paging: false,
            })
            ;(response.categoryOptionCombos || []).forEach((combo) => {
                memberships.set(combo.id, [
                    combo.id,
                    ...(combo.categoryOptions || []).flatMap((option) => [
                        option.id,
                        ...(option.categoryOptionGroups || []).map(
                            (group) => group.id
                        ),
                    ]),
                ])
            })
        }
        if (comboIds.some((id) => !memberships.has(id))) {
            throw new Error(
                'Unable to resolve category filters for the DDC report.'
            )
        }
    }
    const values = new Map()
    records.forEach((record) => {
        const items = new Set([
            ...(memberships.get(record.categoryOptionCombo) || []),
            ...(memberships.get(record.attributeOptionCombo) || []),
        ])
        if (
            !categoryFilters.every(([, ids]) => ids.some((id) => items.has(id)))
        ) {
            return
        }
        if (
            record.value === null ||
            record.value === undefined ||
            record.value === ''
        ) {
            return
        }
        const key = `${record.dataElement}.${record.categoryOptionCombo}`
        if (!values.has(key)) {
            values.set(key, record.value)
        } else {
            // Multiple attribute combinations must not overwrite one another.
            const previous = Number(values.get(key))
            const current = Number(record.value)
            if (!Number.isFinite(previous) || !Number.isFinite(current)) {
                throw new Error(
                    'Multiple non-numeric captured values cannot be combined in a DDC report cell.'
                )
            }
            values.set(key, previous + current)
        }
    })
    return values
}

export const getDdcReport = async (api, options) => {
    const metadata = await api.get(`dataSets/${options.dataSet.id}`, {
        fields: metadataFields,
    })
    const layout = createDdcLayout(metadata, options.period)
    if (!layout.length) {
        throw new Error('The DDC dataset has no report data elements.')
    }
    // Prefer the native grid if the server can actually render every section.
    // 2.42 parses static HTML here; the dynamic DDC template normally yields [].
    // Its custom renderer also ignores selectedUnitOnly, so do not use it for
    // captured-only reports.
    if (!options.selectedUnitOnly) {
        let nativeTables
        try {
            nativeTables = await api.get(
                'dataSetReport',
                {
                    ds: options.dataSet.id,
                    pe: options.period,
                    ou: options.orgUnit,
                    selectedUnitOnly: false,
                    filter: activeFilters({
                        ...options.dataSetDimensions,
                        ...options.orgUnitGroupsOptions,
                    }).map(([id, items]) => `${id}:${items.join(';')}`),
                },
                { headers: { Accept: 'application/json' } }
            )
        } catch (error) {
            // HTML-to-grid failures can be handled locally; authentication,
            // permission and network errors must remain visible to the user.
            if (Number(error.httpStatusCode || error.status) !== 500) {
                throw error
            }
        }
        const expected = buildDdcTables(layout)
        if (
            Array.isArray(nativeTables) &&
            nativeTables.length === expected.length &&
            nativeTables.every(
                (table, index) =>
                    JSON.stringify(
                        table.headers?.map((header) => header.column)
                    ) ===
                        JSON.stringify(
                            expected[index].headers.map(
                                (header) => header.column
                            )
                        ) &&
                    Array.isArray(table.rows) &&
                    table.rows.length === expected[index].rows.length &&
                    table.rows.every(
                        (row, rowIndex) =>
                            Array.isArray(row) &&
                            row.length === expected[index].headers.length &&
                            row[0] === expected[index].rows[rowIndex][0]
                    )
            )
        ) {
            return nativeTables
        }
    }
    const values = options.selectedUnitOnly
        ? await getCapturedValues(api, options)
        : await getAggregatedValues(api, options, layout)
    return buildDdcTables(layout, values)
}
