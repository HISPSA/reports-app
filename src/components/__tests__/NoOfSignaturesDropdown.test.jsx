import { DropDown } from '@dhis2/d2-ui-core'
import { shallow } from 'enzyme'
import React from 'react'
import { noOfSignatureOptions } from '../../redux/actions/dataSetNoOfSignatuesReport.js'
import { NoOfSignaturesDropdown } from '../NoOfSignaturesDropdown.jsx'

jest.mock('@dhis2/d2-ui-core', () => ({ DropDown: 'DropDown' }))

describe('<NoOfSignaturesDropdown />', () => {
    it('enables the dropdown when signature options have loaded', () => {
        const wrapper = shallow(
            <NoOfSignaturesDropdown
                loading={false}
                noOfSignatures={noOfSignatureOptions}
                selected={{ id: '', displayName: '' }}
                selectNoOfSignatures={jest.fn()}
            />
        )
        const dropDown = wrapper.find(DropDown)

        expect(dropDown.prop('disabled')).toBe(false)
        expect(dropDown.prop('menuItems')).toEqual(noOfSignatureOptions)
    })
})
