import Api from 'd2/api/Api'
import {
    buildDdcTables,
    createDdcLayout,
    getDdcReport,
    isDynamicDdcReport,
} from '../ddcReport.js'

const combo = {
    id: 'daily',
    name: 'Daily',
    categoryOptionCombos: Array.from({ length: 31 }, (_, index) => ({
        id: `co${index + 1}`,
        name: `Day ${index + 1}`,
    })),
}
const element = { id: 'de1', name: 'Visits', categoryCombo: combo }
const metadata = {
    sections: [
        { id: 's1', name: 'DDC', sortOrder: 1, dataElements: [element] },
    ],
    dataSetElements: [{ dataElement: element }],
}
const options = {
    dataSet: { id: 'ds1' },
    orgUnit: 'ou6',
    period: '202607',
    selectedUnitOnly: false,
    dataSetDimensions: {},
    orgUnitGroupsOptions: {},
}
const emptyGrid = {
    headers: [{ name: 'dx' }, { name: 'co' }, { name: 'value' }],
    rows: [],
}
const makeApi = (responses = {}) => ({
    get: jest.fn(async (url) => {
        const resource = url.split('?')[0]
        if (Object.prototype.hasOwnProperty.call(responses, resource)) {
            if (responses[resource] instanceof Error) {
                throw responses[resource]
            }
            return responses[resource]
        }
        if (resource === 'dataSets/ds1') {
            return metadata
        }
        if (resource === 'dataSetReport') {
            return []
        }
        if (resource === 'analytics') {
            return emptyGrid
        }
        throw new Error(`Unexpected request: ${resource}`)
    }),
})

describe('DDC report layout', () => {
    it('recognizes only the dynamic daily template', () => {
        expect(isDynamicDdcReport('<table>DDC</table>')).toBe(false)
        expect(
            isDynamicDdcReport(
                '<script>buildCUSTOMHtmlTable;deleteUnnessessaryDayColumns;selectedDataSetId</script>'
            )
        ).toBe(true)
        expect(isDynamicDdcReport([])).toBe(false)
    })
    it.each([
        ['202602', 28],
        ['202402', 29],
        ['210002', 28],
        ['200002', 29],
        ['202604', 30],
        ['202607', 31],
    ])('uses the actual days in %s', (period, days) => {
        const tables = buildDdcTables(createDdcLayout(metadata, period))
        expect(tables[0].headers).toHaveLength(days + 1)
        expect(tables[0].headers[2].column).toBe('Day 2')
        expect(tables[0].headers[days].column).toBe(`Day ${days}`)
    })
    it('preserves zeros and blanks and excludes greyed cells', () => {
        const layout = createDdcLayout(
            {
                ...metadata,
                sections: [
                    {
                        ...metadata.sections[0],
                        greyedFields: [
                            {
                                dataElement: { id: 'de1' },
                                categoryOptionCombo: { id: 'co3' },
                            },
                        ],
                    },
                ],
            },
            options.period
        )
        const [table] = buildDdcTables(
            layout,
            new Map([
                ['de1.co1', 0],
                ['de1.co3', 4],
            ])
        )
        expect(table.rows[0].slice(0, 4)).toEqual(['Visits', 0, '', ''])
    })
    it('honors dataset category overrides, section ordering and non-day columns', () => {
        const override = {
            id: 'override',
            name: 'Summary',
            categoryOptionCombos: [{ id: 'total', name: 'MonthTotal' }],
        }
        const layout = createDdcLayout(
            {
                ...metadata,
                dataSetElements: [
                    { dataElement: element, categoryCombo: override },
                ],
                sections: [
                    metadata.sections[0],
                    { ...metadata.sections[0], name: 'First', sortOrder: 0 },
                ],
            },
            '202602'
        )
        expect(layout[0].title).toBe('First Summary')
        expect(layout[0].columns).toEqual(override.categoryOptionCombos)
    })
    it('rejects incomplete metadata and invalid periods rather than rendering empty reports', () => {
        expect(() => createDdcLayout(metadata, '202613')).toThrow('monthly')
        expect(() => createDdcLayout({ sections: [] }, options.period)).toThrow(
            'no report sections'
        )
        expect(() =>
            createDdcLayout(
                { sections: [{ dataElements: [{ id: 'missing' }] }] },
                options.period
            )
        ).toThrow('Missing report category')
    })
})

describe('DDC report values', () => {
    it('serializes repeated dimensions and filters through the actual d2 API client', async () => {
        const fetchMock = jest.fn(async (url) => {
            const path = new URL(url).pathname
            const body = path.endsWith('/dataSets/ds1')
                ? metadata
                : path.endsWith('/dataSetReport')
                ? []
                : emptyGrid
            return { ok: true, text: async () => JSON.stringify(body) }
        })
        const api = new Api(fetchMock)
        api.baseUrl = 'https://example.test/gp/api'
        await getDdcReport(api, {
            ...options,
            dataSetDimensions: { category: 'option1;option2' },
        })
        const [analyticsUrl] = fetchMock.mock.calls.find(([url]) =>
            new URL(url).pathname.endsWith('/analytics')
        )
        const parsed = new URL(analyticsUrl)
        expect(parsed.pathname).toBe('/gp/api/analytics')
        expect(parsed.searchParams.getAll('dimension')).toEqual([
            'dx:de1',
            'co',
        ])
        expect(parsed.searchParams.getAll('filter')).toEqual([
            'pe:202607',
            'ou:ou6',
            'category:option1;option2',
        ])
    })
    it('uses aggregated analytics with all filters, mapping columns by name', async () => {
        const api = makeApi({
            analytics: {
                headers: [{ name: 'value' }, { name: 'co' }, { name: 'dx' }],
                rows: [
                    [0, 'co1', 'de1'],
                    [12, 'co2', 'de1'],
                ],
            },
        })
        const tables = await getDdcReport(api, {
            ...options,
            dataSetDimensions: { category: 'optionA;optionB' },
            orgUnitGroupsOptions: { groups: 'group1' },
        })
        expect(api.get).toHaveBeenCalledWith(
            'analytics?dimension=dx:de1&dimension=co',
            {
                filter: [
                    'pe:202607',
                    'ou:ou6',
                    'category:optionA;optionB',
                    'groups:group1',
                ],
                skipMeta: true,
            }
        )
        expect(tables[0].rows[0].slice(0, 4)).toEqual(['Visits', 0, 12, ''])
        expect(
            api.get.mock.calls.some(([url]) => url === 'dataValueSets')
        ).toBe(false)
    })
    it('reuses complete native report grids when available', async () => {
        const native = buildDdcTables(
            createDdcLayout(metadata, options.period),
            new Map([['de1.co1', 9]])
        )
        const api = makeApi({ dataSetReport: native })
        expect(await getDdcReport(api, options)).toBe(native)
        expect(
            api.get.mock.calls.some(([url]) => url.startsWith('analytics?'))
        ).toBe(false)
    })
    it('does not accept an incomplete native grid', async () => {
        const api = makeApi({ dataSetReport: [{ headers: [], rows: [] }] })
        await getDdcReport(api, options)
        expect(
            api.get.mock.calls.some(([url]) => url.startsWith('analytics?'))
        ).toBe(true)
    })
    it('handles native HTML-to-grid server failures but does not mask authorization failures', async () => {
        const failure = new Error('Cannot parse HTML')
        failure.httpStatusCode = 500
        await expect(
            getDdcReport(makeApi({ dataSetReport: failure }), options)
        ).resolves.toHaveLength(1)
        failure.httpStatusCode = 403
        await expect(
            getDdcReport(makeApi({ dataSetReport: failure }), options)
        ).rejects.toBe(failure)
    })
    it('surfaces analytics failures and malformed responses without falling back to captured values', async () => {
        await expect(
            getDdcReport(
                makeApi({ analytics: new Error('Analytics unavailable') }),
                options
            )
        ).rejects.toThrow('Analytics unavailable')
        await expect(
            getDdcReport(
                makeApi({ analytics: { headers: [], rows: [] } }),
                options
            )
        ).rejects.toThrow('not a valid report grid')
    })
    it('loads captured values only for the selected OU and period, summing attribute combinations', async () => {
        const record = {
            dataElement: 'de1',
            categoryOptionCombo: 'co1',
            orgUnit: 'ou6',
            period: '202607',
        }
        const api = makeApi({
            dataValueSets: {
                dataValues: [
                    { ...record, attributeOptionCombo: 'ao1', value: '2' },
                    { ...record, attributeOptionCombo: 'ao2', value: '3' },
                    { ...record, categoryOptionCombo: 'co2', value: '0' },
                    { ...record, orgUnit: 'child', value: '99' },
                    { ...record, period: '202606', value: '99' },
                    { ...record, deleted: true, value: '99' },
                ],
            },
        })
        const tables = await getDdcReport(api, {
            ...options,
            selectedUnitOnly: true,
        })
        expect(api.get).toHaveBeenCalledWith('dataValueSets', {
            dataSet: 'ds1',
            orgUnit: 'ou6',
            period: '202607',
            children: false,
        })
        expect(tables[0].rows[0].slice(0, 4)).toEqual(['Visits', 5, '0', ''])
        expect(
            api.get.mock.calls.some(
                ([url]) =>
                    url.startsWith('analytics?') || url === 'dataSetReport'
            )
        ).toBe(false)
    })
    it('applies captured-value category, category-group and OU-group filters', async () => {
        const api = makeApi({
            'organisationUnits/ou6': {
                organisationUnitGroups: [{ id: 'ouGroup' }],
            },
            dataValueSets: {
                orgUnit: 'ou6',
                period: '202607',
                dataValues: [
                    {
                        dataElement: 'de1',
                        categoryOptionCombo: 'co1',
                        attributeOptionCombo: 'a1',
                        value: '7',
                    },
                    {
                        dataElement: 'de1',
                        categoryOptionCombo: 'co1',
                        attributeOptionCombo: 'a2',
                        value: '99',
                    },
                ],
            },
            categoryOptionCombos: {
                categoryOptionCombos: [
                    { id: 'co1', categoryOptions: [{ id: 'day1' }] },
                    {
                        id: 'a1',
                        categoryOptions: [
                            {
                                id: 'attr1',
                                categoryOptionGroups: [{ id: 'attrGroup' }],
                            },
                        ],
                    },
                    { id: 'a2', categoryOptions: [{ id: 'attr2' }] },
                ],
            },
        })
        const tables = await getDdcReport(api, {
            ...options,
            selectedUnitOnly: true,
            dataSetDimensions: { cat: 'attr1', groupSet: 'attrGroup' },
            orgUnitGroupsOptions: { ouGroupSet: 'ouGroup' },
        })
        expect(tables[0].rows[0][1]).toBe('7')
    })
    it('shows blanks when the selected OU is excluded by group filters', async () => {
        const api = makeApi({
            'organisationUnits/ou6': { organisationUnitGroups: [] },
        })
        const tables = await getDdcReport(api, {
            ...options,
            selectedUnitOnly: true,
            orgUnitGroupsOptions: { gs: 'excluded' },
        })
        expect(tables[0].rows[0][1]).toBe('')
        expect(
            api.get.mock.calls.some(([url]) => url === 'dataValueSets')
        ).toBe(false)
    })
})
