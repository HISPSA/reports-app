import {
    actionTypes,
    noOfSignatureOptions,
} from '../../actions/dataSetNoOfSignatuesReport.js'
import {
    dataSetNoOfSignatuesReport,
    defaultSelected,
    defaultState,
} from '../dataSetNoOfSignatuesReport.js'

describe('Reducers - dataSetNoOfSignatuesReport', () => {
    it('stores loaded signature options and clears loading', () => {
        const state = dataSetNoOfSignatuesReport(
            { ...defaultState, loading: true },
            {
                type: actionTypes.LOADING_NUMBER_OF_SIGNATURES_SUCCESS,
                payload: noOfSignatureOptions,
            }
        )

        expect(state).toEqual({
            ...defaultState,
            loading: false,
            noOfSignatures: noOfSignatureOptions,
        })
    })

    it('selects the requested signature count', () => {
        const state = dataSetNoOfSignatuesReport(
            {
                ...defaultState,
                selected: defaultSelected,
                noOfSignatures: noOfSignatureOptions,
            },
            { type: actionTypes.SELECT_NO_OF_SIGNATURES, payload: 2 }
        )

        expect(state.selected).toEqual({ id: 2, displayName: '2' })
    })
})
