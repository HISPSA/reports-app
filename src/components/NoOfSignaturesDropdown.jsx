import i18n from '@dhis2/d2-i18n'
import { DropDown } from '@dhis2/d2-ui-core'
import PropTypes from 'prop-types'
import React from 'react'
import { connect } from 'react-redux'
import { selectNoOfSignatures } from '../redux/actions/dataSetNoOfSignatuesReport.js'
import { formLabel } from '../utils/styles/shared.jsx'

const hintTextLoading = i18n.t('Loading options...')
const hintTextDefault = i18n.t('Select Number Of Signature')

export const NoOfSignaturesDropdown = (props) => (
    <div>
        <span className={formLabel.className}>{props.label}</span>
        <DropDown
            fullWidth={props.fullWidth}
            value={props.selected.id}
            onChange={
                props.onChange ? props.onChange : props.selectNoOfSignatures
            }
            menuItems={props.noOfSignatures}
            hintText={props.loading ? hintTextLoading : hintTextDefault}
            disabled={props.loading}
        />
        {formLabel.styles}
    </div>
)

NoOfSignaturesDropdown.propTypes = {
    loading: PropTypes.bool.isRequired,
    noOfSignatures: PropTypes.array.isRequired,
    selectNoOfSignatures: PropTypes.func.isRequired,
    selected: PropTypes.object.isRequired,
    fullWidth: PropTypes.bool,
    label: PropTypes.string,
    onChange: PropTypes.func,
}

NoOfSignaturesDropdown.defaultProps = {
    onChange: null,
    label: i18n.t('Number of signatures'),
    fullWidth: true,
}

// const mapStateToProps = ({ loading, selected, noOfSignatures }) => ({
//     loading,
//     selected,
//     noOfSignatures,
// })

const mapStateToProps = (state) => ({
    loading: state.dataSetNoOfSignatuesReport.loading,
    noOfSignatures: state.dataSetNoOfSignatuesReport.noOfSignatures,
    selected: state.dataSetNoOfSignatuesReport.selected,
})

const mapDispatchToProps = (dispatch) => ({
    selectNoOfSignatures: (event) =>
        dispatch(selectNoOfSignatures(event.target.value)),
})

export default connect(
    mapStateToProps,
    mapDispatchToProps
)(NoOfSignaturesDropdown)
