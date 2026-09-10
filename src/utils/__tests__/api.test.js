import { getDataSetReport, initApi } from '../api.js'
import { getDdcReport } from '../dataSetReport/ddcReport.js'

jest.mock('../dataSetReport/ddcReport.js', () => ({
    ...jest.requireActual('../dataSetReport/ddcReport.js'),
    getDdcReport: jest.fn(),
}))

const baseOptions = {
    dataSet: { id: 'dataSetId', formType: 'DEFAULT' },
    dataSetDimensions: {},
    noOfSignatures: 3,
    organisationUnitName: 'Clinic A',
    orgUnit: 'orgUnitId',
    orgUnitGroupsOptions: {},
    period: '202607',
    selectedUnitOnly: false,
}

describe('getDataSetReport', () => {
    const get = jest.fn()

    beforeEach(() => {
        get.mockReset()
        initApi({
            Api: {
                getApi: () => ({
                    baseUrl: 'https://example.test/api',
                    get,
                }),
            },
        })
    })

    it('requests custom data set reports as HTML', async () => {
        const html = '<table><tr><td>DDC report</td></tr></table>'
        get.mockResolvedValue(html)

        const result = await getDataSetReport({
            ...baseOptions,
            dataSet: { id: 'ddcDataSetId', formType: 'CUSTOM' },
        })

        expect(get).toHaveBeenCalledWith(
            'dataSetReport/custom',
            expect.objectContaining({
                ds: 'ddcDataSetId',
                ou: 'orgUnitId',
                pe: '202607',
            }),
            { headers: { Accept: 'text/html' } }
        )
        expect(result.data).toBe(html)
        expect(result.dataSetReportContext).toBeUndefined()
        expect(result.fileUrls).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    extension: 'pdf',
                    noOfSignatures: 3,
                }),
            ])
        )
    })

    it('routes the dynamic DDC template to grids and shares them with both downloads', async () => {
        get.mockResolvedValue(
            '<script>buildCUSTOMHtmlTable; deleteUnnessessaryDayColumns; selectedDataSetId</script>'
        )
        const tables = [
            { title: 'DDC', headers: [{ column: 'Day 1' }], rows: [[0]] },
        ]
        getDdcReport.mockResolvedValue(tables)
        const result = await getDataSetReport({
            ...baseOptions,
            dataSet: { id: 'ddcDataSetId', formType: 'CUSTOM' },
        })
        expect(result.data).toBe(tables)
        expect(result.dataSetReportContext).toBeUndefined()
        expect(result.fileUrls.map((file) => file.extension)).toEqual([
            'xls',
            'pdf',
        ])
        result.fileUrls.forEach((file) => {
            expect(file.clientReport.tables).toBe(tables)
            expect(file.clientReport.layout).toBe('ddc')
            expect(file.noOfSignatures).toBe(3)
        })
    })

    it('keeps tabular reports on the JSON request path', async () => {
        const tables = [{ title: 'Tabular report', headers: [], rows: [] }]
        get.mockResolvedValue(tables)

        const result = await getDataSetReport(baseOptions)

        expect(get).toHaveBeenCalledWith(
            'dataSetReport',
            expect.any(Object),
            {}
        )
        expect(result.data).toBe(tables)
        expect(result.dataSetReportContext).toBeUndefined()
        expect(result.fileUrls).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    extension: 'pdf',
                    legacyReport: expect.objectContaining({ tables }),
                    noOfSignatures: 3,
                }),
            ])
        )
    })
})
