import { shallow } from 'enzyme'
import React from 'react'
import { AppComponent } from '../App.jsx'

const renderApp = () => {
    const props = {
        currentSection: 'data-set-report',
        d2: {},
        loadDataSetOptions: jest.fn(),
        loadNoOfSignatures: jest.fn(),
        loadOrganisationUnits: jest.fn(),
        loadPeriodTypes: jest.fn(),
        showSidebar: false,
    }

    shallow(<AppComponent {...props} />)

    return props
}

describe('App initialization', () => {
    it('loads the number-of-signatures options', () => {
        const { loadNoOfSignatures } = renderApp()

        expect(loadNoOfSignatures).toHaveBeenCalledTimes(1)
    })
})
