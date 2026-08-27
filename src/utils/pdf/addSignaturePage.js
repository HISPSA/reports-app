const MAX_SIGNATURES = 3
const REFERENCE_PAGE_WIDTH = 595
const SIGNATURE_X = 90.3
const SIGNATURE_TOP_OFFSET = 50
const SIGNATURE_BLOCK_HEIGHT = 22
const SIGNATURE_FONT_SIZE = 6
const SIGNATURE_DETAILS =
    'Name (PRINT):__________________________    ' +
    'Signature:__________________________    ' +
    'Position:__________________________    ' +
    'Date:____________'

export const normalizeSignatureCount = (value) => {
    const count = Number.parseInt(value, 10)

    if (!Number.isFinite(count)) {
        return 0
    }

    return Math.min(Math.max(count, 0), MAX_SIGNATURES)
}

export const appendLegacySignaturePage = ({
    pdfDocument,
    font,
    requestedCount,
}) => {
    const signatureCount = normalizeSignatureCount(requestedCount)

    if (signatureCount === 0) {
        return null
    }

    const pages = pdfDocument.getPages()
    const sourcePage = pages[pages.length - 1]
    const { width, height } = sourcePage.getSize()
    const signaturePage = pdfDocument.addPage([width, height])
    const x = (width / REFERENCE_PAGE_WIDTH) * SIGNATURE_X
    let y = height - SIGNATURE_TOP_OFFSET

    for (let index = 0; index < signatureCount; index += 1) {
        signaturePage.drawText('Signed of by', {
            x,
            y,
            font,
            size: SIGNATURE_FONT_SIZE,
        })
        signaturePage.drawText(SIGNATURE_DETAILS, {
            x,
            y: y - SIGNATURE_FONT_SIZE,
            font,
            size: SIGNATURE_FONT_SIZE,
        })
        y -= SIGNATURE_BLOCK_HEIGHT
    }

    return signaturePage
}

export const addSignaturePage = async (pdfBytes, requestedCount) => {
    const signatureCount = normalizeSignatureCount(requestedCount)

    if (signatureCount === 0) {
        return new Uint8Array(pdfBytes)
    }

    const { PDFDocument, StandardFonts } = await import('pdf-lib')
    const pdfDocument = await PDFDocument.load(pdfBytes)
    const font = await pdfDocument.embedFont(StandardFonts.Helvetica)

    appendLegacySignaturePage({
        pdfDocument,
        font,
        requestedCount: signatureCount,
    })

    return pdfDocument.save()
}
