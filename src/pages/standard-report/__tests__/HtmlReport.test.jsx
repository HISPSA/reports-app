import { wrapHtmlInTemplate } from '../HtmlReport.jsx'

jest.mock('../../../utils/api.js', () => ({
    getContextPath: () => '/gp',
}))

describe('wrapHtmlInTemplate', () => {
    it('preserves report HTML and context-relative assets', () => {
        const result = wrapHtmlInTemplate('<div id="report">Report</div>')
        expect(result).toContain('<div id="report">Report</div>')
        expect(result).toContain('/gp/dhis-web-commons/')
        expect(result).not.toContain('/dhis-web-commons/oust/oust.js')
    })

    it('does not add data set compatibility code to standard reports', () => {
        const result = wrapHtmlInTemplate('<div id="report"></div>')

        expect(result).not.toContain('selectedDataSetId')
        expect(result).not.toContain('dataValueSets.json')
    })
})
