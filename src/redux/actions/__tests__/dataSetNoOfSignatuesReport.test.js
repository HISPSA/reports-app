import { mockStore } from '../../../utils/test-helpers/mockStore.js'
import {
    loadNoOfSignatures,
    loadingNoOfSignaturesStart,
    NoOfSignaturesSuccess,
    noOfSignatureOptions,
} from '../dataSetNoOfSignatuesReport.js'

describe('Actions - dataSetNoOfSignatuesReport', () => {
    it('loads the available signature counts', () => {
        const store = mockStore({
            dataSetNoOfSignatuesReport: { noOfSignatures: [] },
        })

        store.dispatch(loadNoOfSignatures())

        expect(store.getActions()).toEqual([
            loadingNoOfSignaturesStart(),
            NoOfSignaturesSuccess(noOfSignatureOptions),
        ])
    })
})
