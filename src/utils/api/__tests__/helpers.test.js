import {
    attachLegacyReportToPdf,
    getDataSetReportFileUrls,
} from '../helpers.js'

jest.mock('../../api.js', () => ({
    getApi: () => ({ baseUrl: 'https://example.test/api' }),
}))

describe('getDataSetReportFileUrls', () => {
    it('attaches the selected signature count to PDF and XLS downloads', () => {
        const files = getDataSetReportFileUrls('dataSetReport', {
            dataSet: { id: 'dataSetId' },
            dataSetDimensions: {},
            noOfSignatures: 3,
            orgUnit: 'orgUnitId',
            orgUnitGroupsOptions: {},
            period: '202608',
            selectedUnitOnly: false,
        })

        expect(files).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    extension: 'pdf',
                    noOfSignatures: 3,
                }),
                expect.objectContaining({
                    extension: 'xls',
                    noOfSignatures: 3,
                }),
            ])
        )
        expect(files[0].url).toContain('noOfSignatures=3')
    })
})

describe('attachLegacyReportToPdf', () => {
    it('attaches report data and metadata only to the PDF download', () => {
        const files = [
            { extension: 'xls', url: 'report.xls' },
            { extension: 'pdf', url: 'report.pdf' },
        ]
        const tables = [{ title: 'Report table' }]
        const result = attachLegacyReportToPdf(files, tables, {
            organisationUnitName: 'Clinic A',
            period: '202608',
        })

        expect(result[0]).toEqual(files[0])
        expect(result[1]).toEqual({
            ...files[1],
            legacyReport: {
                tables,
                organisationUnitName: 'Clinic A',
                period: '202608',
            },
        })
    })
})
