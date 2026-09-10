import fontkit from '@pdf-lib/fontkit'
import parseFixedPeriod from 'd2/period/parser'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import ubuntuBoldUrl from '../../assets/fonts/Ubuntu-B.ttf'
import ubuntuRegularUrl from '../../assets/fonts/Ubuntu-R.ttf'
import ubuntuItalicUrl from '../../assets/fonts/Ubuntu-RI.ttf'
import {
    appendLegacySignaturePage,
    normalizeSignatureCount,
} from './addSignaturePage.js'

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const PAGE_LEFT = 36
const PAGE_RIGHT = 36
const FIRST_TITLE_Y = 790
const FOOTER_Y = 45
const MIN_CONTENT_Y = 60
const TITLE_TO_SUBTITLE = 44
const SUBTITLE_TO_HEADER_BOTTOM = 50
const SECTION_GAP = 16
const DEFAULT_ROW_HEIGHT = 18
const LINE_HEIGHT = 12
const CELL_VERTICAL_PADDING = 6
const TABLE_WIDTH = PAGE_WIDTH - PAGE_LEFT - PAGE_RIGHT
const REFERENCE_LABEL_COLUMN_WIDTH = 427.91
const TITLE_FONT_SIZE = 16
const TABLE_FONT_SIZE = 12
const FOOTER_FONT_SIZE = 9

const loadUbuntuFontBytes = async () => {
    const responses = await Promise.all(
        [ubuntuRegularUrl, ubuntuBoldUrl, ubuntuItalicUrl].map((url) =>
            fetch(url)
        )
    )

    if (responses.some((response) => !response.ok)) {
        throw new Error('Unable to load the bundled report fonts')
    }

    const [regular, bold, italic] = await Promise.all(
        responses.map((response) => response.arrayBuffer())
    )

    return { regular, bold, italic }
}

const embedReportFonts = async (pdfDocument, providedFontBytes) => {
    try {
        const fontBytes = providedFontBytes || (await loadUbuntuFontBytes())
        const normalizeFontBytes = (bytes) =>
            new Uint8Array(
                bytes instanceof ArrayBuffer ? bytes : Array.from(bytes)
            )
        pdfDocument.registerFontkit(fontkit)

        return {
            regularFont: await pdfDocument.embedFont(
                normalizeFontBytes(fontBytes.regular),
                { subset: true }
            ),
            boldFont: await pdfDocument.embedFont(
                normalizeFontBytes(fontBytes.bold),
                { subset: true }
            ),
            italicFont: await pdfDocument.embedFont(
                normalizeFontBytes(fontBytes.italic),
                { subset: true }
            ),
        }
    } catch (error) {
        // Keep PDF downloads available if the bundled fonts cannot be loaded.
    }

    return {
        regularFont: await pdfDocument.embedFont(StandardFonts.Helvetica),
        boldFont: await pdfDocument.embedFont(StandardFonts.HelveticaBold),
        italicFont: await pdfDocument.embedFont(StandardFonts.HelveticaOblique),
    }
}

const toPdfText = (value) =>
    String(value ?? '').replace(
        /[^\x20-\xff\u2000-\u206f\u20ac\u2122\u2212\u2215]/g,
        '?'
    )

const formatGeneratedDate = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

const getPeriodName = (period) => {
    try {
        return parseFixedPeriod(period).name
    } catch (error) {
        return period
    }
}

const getColumnWidths = (columnCount) => {
    if (columnCount <= 1) {
        return [TABLE_WIDTH]
    }

    const remainingWidth = TABLE_WIDTH - REFERENCE_LABEL_COLUMN_WIDTH
    const valueColumnWidth = remainingWidth / (columnCount - 1)

    return [
        REFERENCE_LABEL_COLUMN_WIDTH,
        ...Array(columnCount - 1).fill(valueColumnWidth),
    ]
}

const wrapText = (value, font, fontSize, maxWidth) => {
    const text = toPdfText(value).trim()

    if (!text) {
        return ['']
    }

    const words = text.split(/\s+/)
    const lines = []
    let currentLine = ''

    words.forEach((word) => {
        const candidate = currentLine ? `${currentLine} ${word}` : word

        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
            currentLine = candidate
            return
        }

        if (currentLine) {
            lines.push(currentLine)
            currentLine = word
            return
        }

        let fragment = ''
        word.split('').forEach((character) => {
            const candidateFragment = fragment + character

            if (
                fragment &&
                font.widthOfTextAtSize(candidateFragment, fontSize) > maxWidth
            ) {
                lines.push(fragment)
                fragment = character
            } else {
                fragment = candidateFragment
            }
        })
        currentLine = fragment
    })

    if (currentLine) {
        lines.push(currentLine)
    }

    return lines
}

const getCellLines = (cells, columnWidths, font) =>
    columnWidths.map((width, index) =>
        wrapText(cells[index], font, TABLE_FONT_SIZE, width - 8)
    )

const getRowLayout = (cells, columnWidths, font) => {
    const lines = getCellLines(cells, columnWidths, font)
    const lineCount = Math.max(...lines.map((cellLines) => cellLines.length))

    return {
        lines,
        height: Math.max(
            DEFAULT_ROW_HEIGHT,
            lineCount * LINE_HEIGHT + CELL_VERTICAL_PADDING
        ),
    }
}

const drawCenteredText = ({ page, text, font, size, x, y, width }) => {
    const normalizedText = toPdfText(text)
    const textWidth = font.widthOfTextAtSize(normalizedText, size)

    page.drawText(normalizedText, {
        x: x + Math.max((width - textWidth) / 2, 0),
        y,
        font,
        size,
    })
}

const drawRow = ({ page, rowLayout, columnWidths, y, font, rgb, fill }) => {
    let x = PAGE_LEFT

    columnWidths.forEach((width, columnIndex) => {
        page.drawRectangle({
            x,
            y,
            width,
            height: rowLayout.height,
            color: fill,
            borderColor: rgb(0, 0, 0),
            borderWidth: 2,
        })

        const lines = rowLayout.lines[columnIndex]
        let textY = y + 3 + (lines.length - 1) * LINE_HEIGHT

        lines.forEach((line) => {
            drawCenteredText({
                page,
                text: line,
                font,
                size: TABLE_FONT_SIZE,
                x,
                y: textY,
                width,
            })
            textY -= LINE_HEIGHT
        })
        x += width
    })
}

const normalizeTable = (table) => ({
    title: table.title || '',
    headers: (table.headers || []).map((header) =>
        typeof header === 'object' ? header.column : header
    ),
    rows: (table.rows || []).map((row) =>
        row.map((cell) => (cell || cell === 0 ? cell : ''))
    ),
})

// A daily DDC grid can have 31 value columns. Keep the legacy portrait
// geometry unchanged for other datasets, and paginate these grids explicitly.
const drawDdcTables = ({
    pdfDocument,
    tables,
    subtitle,
    regularFont,
    boldFont,
    italicFont,
    generatedAt,
}) => {
    const width = 842
    const height = 595
    const maxValueColumns = 10
    const contentWidth = width - PAGE_LEFT - PAGE_RIGHT

    tables.forEach((table) => {
        for (
            let start = 1;
            start < table.headers.length;
            start += maxValueColumns
        ) {
            const end = Math.min(start + maxValueColumns, table.headers.length)
            const headers = [
                table.headers[0],
                ...table.headers.slice(start, end),
            ]
            const widths = [
                280,
                ...Array(end - start).fill(
                    (contentWidth - 280) / (end - start)
                ),
            ]
            const headerLayout = getRowLayout(headers, widths, regularFont)
            let page
            let cursor
            const newPage = () => {
                page = pdfDocument.addPage([width, height])
                cursor = height - 40
                const title = `${table.title} (${headers[1]} - ${
                    headers[headers.length - 1]
                })`
                ;[
                    [title, boldFont, TITLE_FONT_SIZE],
                    [subtitle, italicFont, TABLE_FONT_SIZE],
                ].forEach(([text, font, size]) => {
                    wrapText(text, font, size, contentWidth).forEach((line) => {
                        drawCenteredText({
                            page,
                            text: line,
                            font,
                            size,
                            x: PAGE_LEFT,
                            y: cursor,
                            width: contentWidth,
                        })
                        cursor -= size + 4
                    })
                    cursor -= 8
                })
                cursor -= headerLayout.height
                if (cursor < MIN_CONTENT_Y + DEFAULT_ROW_HEIGHT) {
                    throw new Error(
                        'The DDC report headings are too large to fit on a PDF page.'
                    )
                }
                drawRow({
                    page,
                    rowLayout: headerLayout,
                    columnWidths: widths,
                    y: cursor,
                    font: regularFont,
                    rgb,
                    fill: rgb(1, 1, 1),
                })
                page.drawText(
                    `Generated: ${formatGeneratedDate(generatedAt)}`,
                    {
                        x: PAGE_LEFT,
                        y: FOOTER_Y,
                        font: regularFont,
                        size: FOOTER_FONT_SIZE,
                    }
                )
            }
            newPage()
            table.rows.forEach((row, rowIndex) => {
                const cells = [row[0], ...row.slice(start, end)]
                const rowLayout = getRowLayout(cells, widths, regularFont)
                if (cursor - rowLayout.height < MIN_CONTENT_Y) {
                    newPage()
                }
                // Split an unusually long cell across pages instead of clipping it.
                let lines = rowLayout.lines
                while (lines.some((cell) => cell.length)) {
                    const availableLines = Math.floor(
                        (cursor - MIN_CONTENT_Y - CELL_VERTICAL_PADDING) /
                            LINE_HEIGHT
                    )
                    if (availableLines < 1) {
                        newPage()
                        continue
                    }
                    const part = lines.map((cell) =>
                        cell.slice(0, availableLines)
                    )
                    const partHeight = Math.max(
                        DEFAULT_ROW_HEIGHT,
                        Math.max(...part.map((cell) => cell.length)) *
                            LINE_HEIGHT +
                            CELL_VERTICAL_PADDING
                    )
                    cursor -= partHeight
                    drawRow({
                        page,
                        rowLayout: { lines: part, height: partHeight },
                        columnWidths: widths,
                        y: cursor,
                        font: regularFont,
                        rgb,
                        fill:
                            rowIndex % 2 === 0
                                ? rgb(0.9, 0.9, 0.9)
                                : rgb(1, 1, 1),
                    })
                    lines = lines.map((cell) => cell.slice(availableLines))
                    if (lines.some((cell) => cell.length)) {
                        newPage()
                    }
                }
            })
        }
    })
}

export const createLegacyDataSetReportPdf = async ({
    tables,
    organisationUnitName,
    period,
    signatureCount,
    fontBytes,
    layout,
    generatedAt = new Date(),
}) => {
    const pdfDocument = await PDFDocument.create()
    const { regularFont, boldFont, italicFont } = await embedReportFonts(
        pdfDocument,
        fontBytes
    )
    const subtitle = [organisationUnitName, getPeriodName(period)]
        .filter(Boolean)
        .join(' ')
    const normalizedTables = (tables || []).map(normalizeTable)
    if (layout === 'ddc') {
        drawDdcTables({
            pdfDocument,
            tables: normalizedTables,
            subtitle,
            regularFont,
            boldFont,
            italicFont,
            generatedAt,
        })
        appendLegacySignaturePage({
            pdfDocument,
            font: regularFont,
            requestedCount: normalizeSignatureCount(signatureCount),
        })
        return pdfDocument.save()
    }
    let page
    let titleY

    const addReportPage = () => {
        page = pdfDocument.addPage([PAGE_WIDTH, PAGE_HEIGHT])
        titleY = FIRST_TITLE_Y
        page.drawText(`Generated: ${formatGeneratedDate(generatedAt)}`, {
            x: 90.3,
            y: FOOTER_Y,
            font: regularFont,
            size: FOOTER_FONT_SIZE,
        })
    }

    addReportPage()

    normalizedTables.forEach((table) => {
        const columnCount = Math.max(table.headers.length, 1)
        const columnWidths = getColumnWidths(columnCount)
        const headerLayout = getRowLayout(
            table.headers,
            columnWidths,
            regularFont
        )
        const rowLayouts = table.rows.map((row) =>
            getRowLayout(row, columnWidths, regularFont)
        )
        const rowsHeight = rowLayouts.reduce(
            (height, rowLayout) => height + rowLayout.height,
            0
        )
        const sectionHeight =
            TITLE_TO_SUBTITLE + SUBTITLE_TO_HEADER_BOTTOM + rowsHeight

        if (
            titleY !== FIRST_TITLE_Y &&
            titleY - sectionHeight < MIN_CONTENT_Y
        ) {
            addReportPage()
        }

        drawCenteredText({
            page,
            text: table.title,
            font: boldFont,
            size: TITLE_FONT_SIZE,
            x: 0,
            y: titleY,
            width: PAGE_WIDTH,
        })
        drawCenteredText({
            page,
            text: subtitle,
            font: italicFont,
            size: TABLE_FONT_SIZE,
            x: 0,
            y: titleY - TITLE_TO_SUBTITLE,
            width: PAGE_WIDTH,
        })

        let rowBottom = titleY - TITLE_TO_SUBTITLE - SUBTITLE_TO_HEADER_BOTTOM

        drawRow({
            page,
            rowLayout: headerLayout,
            columnWidths,
            y: rowBottom,
            font: regularFont,
            rgb,
            fill: rgb(1, 1, 1),
        })

        rowLayouts.forEach((rowLayout, rowIndex) => {
            rowBottom -= rowLayout.height
            drawRow({
                page,
                rowLayout,
                columnWidths,
                y: rowBottom,
                font: regularFont,
                rgb,
                fill: rowIndex % 2 === 0 ? rgb(0.9, 0.9, 0.9) : rgb(1, 1, 1),
            })
        })

        titleY = rowBottom - SECTION_GAP
    })

    appendLegacySignaturePage({
        pdfDocument,
        font: regularFont,
        requestedCount: normalizeSignatureCount(signatureCount),
    })

    return pdfDocument.save()
}
