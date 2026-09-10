import { read, utils, write } from 'xlsx'
import { createDdcWorkbook } from '../downloadDdcSpreadsheet.js'

it('exports the same section headings, zero values, blanks and text without formulas', () => {
    const table = {
        title: 'Section / with a long name: [DDC]',
        headers: [
            { column: 'Data element' },
            { column: 'Day 1' },
            { column: 'Day 2' },
        ],
        rows: [
            ['Visits', 0, ''],
            ['=not a formula', 12, 3],
        ],
    }
    const workbook = createDdcWorkbook({
        tables: [table, table],
        organisationUnitName: 'Clinic',
        period: '202607',
    })
    const loaded = read(write(workbook, { type: 'array', bookType: 'biff8' }), {
        type: 'array',
    })
    expect(loaded.SheetNames).toEqual(['Report 1', 'Report 2'])
    const sheet = loaded.Sheets['Report 1']
    const rows = utils.sheet_to_json(sheet, { header: 1, defval: '' })
    expect(rows[3]).toEqual(['Data element', 'Day 1', 'Day 2'])
    expect(rows[4]).toEqual(['Visits', 0, ''])
    expect(sheet.A6.f).toBeUndefined()
    expect(sheet.A6.v).toBe('=not a formula')
})
