import { addSignaturePage } from './addSignaturePage.js'

const DEFAULT_FILENAME = 'data-set-report.pdf'

const getFilename = (response) => {
    const disposition = response.headers.get('content-disposition') || ''
    const encodedMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i)
    const plainMatch = disposition.match(/filename="?([^";]+)"?/i)

    if (encodedMatch) {
        return decodeURIComponent(encodedMatch[1])
    }

    return plainMatch ? plainMatch[1] : DEFAULT_FILENAME
}

const savePdf = (pdfBytes, filename) => {
    const blob = new Blob([pdfBytes], { type: 'application/pdf' })
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = objectUrl
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
}

export const downloadPdfWithSignatures = async (
    url,
    signatureCount,
    legacyReport
) => {
    if (legacyReport && Array.isArray(legacyReport.tables)) {
        const { createLegacyDataSetReportPdf } = await import(
            './createLegacyDataSetReportPdf.js'
        )
        const signedPdfBytes = await createLegacyDataSetReportPdf({
            ...legacyReport,
            signatureCount,
        })

        savePdf(signedPdfBytes, DEFAULT_FILENAME)
        return
    }

    const response = await fetch(url, { credentials: 'same-origin' })

    if (!response.ok) {
        throw new Error(`Unable to download PDF (${response.status})`)
    }

    const pdfBytes = await response.arrayBuffer()
    const signedPdfBytes = await addSignaturePage(pdfBytes, signatureCount)

    savePdf(signedPdfBytes, getFilename(response))
}
