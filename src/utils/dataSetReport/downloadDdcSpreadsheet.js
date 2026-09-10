import { utils, writeFile } from 'xlsx'

export const createDdcWorkbook = ({ tables, organisationUnitName, period }) => {
    const workbook = utils.book_new()
    tables.forEach((table, index) => {
        const sheet = utils.aoa_to_sheet([
            [table.title],
            [organisationUnitName || '', period],
            [],
            table.headers.map((header) => header.column),
            ...table.rows,
        ])
        sheet['!cols'] = table.headers.map((_, column) => ({
            wch: column === 0 ? 55 : 14,
        }))
        // Numbered sheets avoid duplicate names and Excel's title restrictions.
        utils.book_append_sheet(workbook, sheet, `Report ${index + 1}`)
    })
    return workbook
}

export const downloadDdcSpreadsheet = (report) =>
    writeFile(createDdcWorkbook(report), 'data-set-report.xls', {
        bookType: 'biff8',
    })
