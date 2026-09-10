import i18n from '@dhis2/d2-i18n'
import PropTypes from 'prop-types'
import React, { useState } from 'react'
import { downloadPdfWithSignatures } from '../../utils/pdf/downloadPdfWithSignatures.js'
import styles from './DownloadOptions.module.css'

const prefix = i18n.t('Download as')
const preparingPdfText = i18n.t('Preparing download...')
const pdfErrorText = i18n.t(
    'The report download could not be prepared. Please try again.'
)

export const DownloadOption = ({ file }) => {
    const [isPreparing, setIsPreparing] = useState(false)
    const [hasError, setHasError] = useState(false)
    const shouldAddSignatures =
        file.extension === 'pdf' && file.noOfSignatures > 0

    const onClick = async (event) => {
        if (!shouldAddSignatures && !file.clientReport) {
            return
        }

        event.preventDefault()

        if (isPreparing) {
            return
        }

        setIsPreparing(true)
        setHasError(false)

        try {
            if (file.extension === 'xls' && file.clientReport) {
                const { downloadDdcSpreadsheet } = await import(
                    '../../utils/dataSetReport/downloadDdcSpreadsheet.js'
                )
                await downloadDdcSpreadsheet(file.clientReport)
            } else {
                await downloadPdfWithSignatures(
                    file.url,
                    file.noOfSignatures,
                    file.clientReport || file.legacyReport
                )
            }
        } catch (error) {
            setHasError(true)
        } finally {
            setIsPreparing(false)
        }
    }

    return (
        <React.Fragment>
            <a
                aria-disabled={isPreparing}
                className={styles.downloadButton}
                href={file.clientReport ? '#' : file.url}
                download
                onClick={onClick}
                tabIndex="0"
                rel="noreferrer"
                target={file.extension === 'pdf' ? '_blank' : '_self'}
            >
                {isPreparing ? preparingPdfText : `${prefix} ${file.extension}`}
            </a>
            {hasError && (
                <span className={styles.downloadError} role="alert">
                    {pdfErrorText}
                </span>
            )}
        </React.Fragment>
    )
}

DownloadOption.propTypes = {
    file: PropTypes.shape({
        extension: PropTypes.string.isRequired,
        url: PropTypes.string.isRequired,
        clientReport: PropTypes.object,
        legacyReport: PropTypes.shape({
            tables: PropTypes.array.isRequired,
            organisationUnitName: PropTypes.string,
            period: PropTypes.string,
        }),
        noOfSignatures: PropTypes.number,
    }),
}

export const DownloadOptions = ({ fileUrls }) => (
    <div className={styles.downloadOptionsContainer}>
        {fileUrls.map((file) => (
            <DownloadOption file={file} key={file.url} />
        ))}
    </div>
)

DownloadOptions.propTypes = {
    fileUrls: PropTypes.array.isRequired,
}
