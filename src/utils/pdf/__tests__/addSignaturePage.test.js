import { PDFDocument } from 'pdf-lib'
import { decodePDFRawStream, PDFArray, PDFRawStream } from 'pdf-lib/cjs/core'
import {
    addSignaturePage,
    normalizeSignatureCount,
} from '../addSignaturePage.js'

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

describe('addSignaturePage', () => {
    it('appends a signature page with the same dimensions as the report', async () => {
        const sourceDocument = await PDFDocument.create()
        sourceDocument.addPage([842, 595])
        const sourceBytes = await sourceDocument.save()

        const resultBytes = await addSignaturePage(sourceBytes, 3)
        const resultDocument = await PDFDocument.load(resultBytes)
        const pages = resultDocument.getPages()

        expect(pages).toHaveLength(2)
        expect(pages[1].getSize()).toEqual({ width: 842, height: 595 })
    })

    it('uses the compact positions from the DHIS2 2.40 signature page', async () => {
        const sourceDocument = await PDFDocument.create()
        sourceDocument.addPage([595, 842])
        const sourceBytes = await sourceDocument.save()

        const resultBytes = await addSignaturePage(sourceBytes, 3)
        const resultDocument = await PDFDocument.load(resultBytes)
        const signaturePage = resultDocument.getPages()[1]
        const content = getPageContent(resultDocument, signaturePage)

        expect(content).toContain('1 0 0 1 90.3 792 Tm')
        expect(content).toContain('1 0 0 1 90.3 786 Tm')
        expect(content).toContain('1 0 0 1 90.3 770 Tm')
        expect(content).toContain('1 0 0 1 90.3 764 Tm')
        expect(content).toContain('1 0 0 1 90.3 748 Tm')
        expect(content).toContain('1 0 0 1 90.3 742 Tm')
    })

    it('does not append a page when no signatures are requested', async () => {
        const sourceDocument = await PDFDocument.create()
        sourceDocument.addPage()
        const sourceBytes = await sourceDocument.save()

        const resultBytes = await addSignaturePage(sourceBytes, 0)
        const resultDocument = await PDFDocument.load(resultBytes)

        expect(resultDocument.getPageCount()).toBe(1)
    })

    it('limits the requested number of signatures to the supported range', () => {
        expect(normalizeSignatureCount(-1)).toBe(0)
        expect(normalizeSignatureCount(2)).toBe(2)
        expect(normalizeSignatureCount(20)).toBe(3)
    })
})
