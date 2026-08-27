import fs from 'fs'
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib'
import { decodePDFRawStream, PDFArray, PDFRawStream } from 'pdf-lib/cjs/core'
import { createLegacyDataSetReportPdf } from '../createLegacyDataSetReportPdf.js'

const getPageContent = (pdfDocument, page) => {
    const contents = page.node.Contents()
    const streams =
        contents instanceof PDFArray
            ? contents
                  .asArray()
                  .map((stream) =>
                      pdfDocument.context.lookup(stream, PDFRawStream)
                  )
            : [pdfDocument.context.lookup(contents, PDFRawStream)]

    return streams
        .map((stream) =>
            Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')
        )
        .join('\n')
}

const tables = [
    {
        title: 'ART Monthly MonthTotal',
        headers: [{ column: 'Data element' }, { column: 'MonthTotal' }],
        rows: [
            ['ART adult naive start ART in month', 16],
            ['ART child under 15 years naive start ART in month', 0],
        ],
    },
]

const getUbuntuFontBytes = () => ({
    regular: fs.readFileSync(`${process.cwd()}/src/assets/fonts/Ubuntu-R.ttf`),
    bold: fs.readFileSync(`${process.cwd()}/src/assets/fonts/Ubuntu-B.ttf`),
    italic: fs.readFileSync(`${process.cwd()}/src/assets/fonts/Ubuntu-RI.ttf`),
})

const getEmbeddedFontHeaders = (pdfDocument) => {
    const resources = pdfDocument.getPages()[0].node.Resources()
    const fonts = resources.lookup(PDFName.of('Font'), PDFDict)

    return fonts.keys().map((key) => {
        const font = fonts.lookup(key, PDFDict)
        const descendants = font.lookup(PDFName.of('DescendantFonts'), PDFArray)
        const descendant = pdfDocument.context.lookup(
            descendants.get(0),
            PDFDict
        )
        const descriptor = descendant.lookup(
            PDFName.of('FontDescriptor'),
            PDFDict
        )
        const fontFile = descriptor.lookup(
            PDFName.of('FontFile2'),
            PDFRawStream
        )

        return Buffer.from(decodePDFRawStream(fontFile).decode())
            .subarray(0, 4)
            .toString('hex')
    })
}

describe('createLegacyDataSetReportPdf', () => {
    it('recreates the reference A4 table geometry and signature page', async () => {
        const resultBytes = await createLegacyDataSetReportPdf({
            tables,
            organisationUnitName: 'gp Bophelong Clinic (Johannesburg A)',
            period: '202605',
            signatureCount: 3,
            generatedAt: new Date(2026, 7, 27),
            fontBytes: getUbuntuFontBytes(),
        })
        const resultDocument = await PDFDocument.load(resultBytes)
        const pages = resultDocument.getPages()
        const reportContent = getPageContent(resultDocument, pages[0])
        const signatureContent = getPageContent(resultDocument, pages[1])

        expect(pages).toHaveLength(2)
        expect(pages[0].getSize()).toEqual({ width: 595, height: 842 })
        expect(pages[1].getSize()).toEqual({ width: 595, height: 842 })
        expect(reportContent).toContain('1 0 0 1 36 696 cm')
        expect(reportContent).toContain('1 0 0 1 463.91 696 cm')
        expect(reportContent).toContain('1 0 0 1 36 678 cm')
        expect(reportContent).toContain('1 0 0 1 463.91 678 cm')
        expect(reportContent).toContain('1 0 0 1 200.452 790 Tm')
        expect(reportContent).toMatch(/1 0 0 1 [\d.]+ 746 Tm/)
        expect(signatureContent).toContain('1 0 0 1 90.3 792 Tm')
        expect(signatureContent).not.toContain('1 0 0 1 42 796 Tm')
    })

    it('does not add a signature page when none are requested', async () => {
        const resultBytes = await createLegacyDataSetReportPdf({
            tables,
            period: '202605',
            signatureCount: 0,
        })
        const resultDocument = await PDFDocument.load(resultBytes)

        expect(resultDocument.getPageCount()).toBe(1)
    })

    it('embeds the same Ubuntu font family used by the reference PDF', async () => {
        const resultBytes = await createLegacyDataSetReportPdf({
            tables,
            period: '202605',
            signatureCount: 3,
            fontBytes: getUbuntuFontBytes(),
        })
        const resultDocument = await PDFDocument.load(resultBytes)
        const resources = resultDocument.getPages()[0].node.Resources()
        const fonts = resources.lookup(PDFName.of('Font'), PDFDict)
        const fontNames = fonts
            .keys()
            .map((key) => fonts.lookup(key, PDFDict))
            .map((font) =>
                font.lookup(PDFName.of('BaseFont'), PDFName).toString()
            )

        expect(fontNames.some((name) => /^\/Ubuntu-\d+$/.test(name))).toBe(true)
        expect(fontNames.some((name) => /^\/Ubuntu-Bold-\d+$/.test(name))).toBe(
            true
        )
        expect(
            fontNames.some((name) => /^\/Ubuntu-Italic-\d+$/.test(name))
        ).toBe(true)
        const embeddedFontHeaders = getEmbeddedFontHeaders(resultDocument)
        const validTrueTypeHeaders = new Set([
            '00010000',
            '74727565',
            '4f54544f',
        ])

        expect(embeddedFontHeaders).not.toContain('774f4646')
        expect(
            embeddedFontHeaders.every((header) =>
                validTrueTypeHeaders.has(header)
            )
        ).toBe(true)
    })
})
