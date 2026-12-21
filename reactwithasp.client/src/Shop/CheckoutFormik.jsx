import React, { useState } from 'react';
import * as Yup from 'yup';
import { useFormik } from 'formik';
import { nullOrUndefined } from '@/MgUtility.js';
import { axiosInstance } from '@/axiosDefault.jsx';
import InputGroup from 'react-bootstrap/InputGroup';
import Alert from 'react-bootstrap/Alert';
import AddressAutocompleteInput from './AddressAutocompleteInput.jsx';

import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from "react-router";
import { clearCart } from '@/features/cart/cartSlice.jsx'
import { setGuest } from '@/features/login/loginSlice.jsx'

const validationSchema = Yup.object({
  firstName:  Yup.string().min( 2, 'First Name must be at least 2 characters long.').required('First Name is required.'),
  lastName:   Yup.string().min( 2, 'Last Name must be at least 2 characters long.').required('Last Name is required.'),
  deliveryAddress: Yup.string().min(3, 'Delivery Address is required.').required('Delivery Address is required.'),
  deliveryNotes: Yup.string()
    .max(500, 'Delivery Notes cannot exceed 500 characters.')
    .matches(/^[A-Za-z0-9\s\-\.\,\(\)\:\/\!\?\#\'\"\;\&\%\n\r]*$/, 'Delivery notes contain invalid characters.'),
  shipEmail:  Yup.string().email( 'Invalid email format.').required('Email is required.')
});

const CheckoutFormik = () =>
{
  const dispatch = useDispatch();
  let navigate = useNavigate();
  const [submitError, setSubmitError] = useState(null);

  const cart = useSelector(state => state.cart.cartLines);

  let _firstname;
  let _lastname;

  const guest = useSelector(state => state.login.guest);
  const guestID = !nullOrUndefined(guest) ? guest.id : null;

  _firstname = (guest === null) ? '' : guest.firstname;
  _lastname = (guest === null) ? '' : guest.lastname;

  const loginValue = useSelector(state => state.login.user);
  const myUserId = (loginValue === null) ? undefined : loginValue.appUserId;

  _firstname = (loginValue === null) ? _firstname : loginValue.firstname;
  _lastname = (loginValue === null) ? _lastname : loginValue.lastname;

  let _email = (loginValue === null) ? '' : loginValue.email;

  const initVals = {
    firstName: nullOrUndefined(_firstname) ? '' : _firstname,
    lastName:  nullOrUndefined(_lastname)  ? '' : _lastname,
    deliveryAddress: '',
    gotGeo: false,
    formattedAddress: '',
    sourceAddress: '',
    latitude: null,
    longitude: null,
    confidence: null,
    deliveryNotes: '',
    shipEmail: nullOrUndefined(_email) ? '' : _email,
  };


  const markAllFieldsAsTouched = (values, setTouched) => {
    const touchedFields = Object.keys(values).reduce((acc, key) => {
      acc[key] = true;
      return acc;
    }, {});
    setTouched(touchedFields);
  };

  const validateBeforeSubmit = (e) =>
  {
    e.preventDefault(); // Dont submit yet. Run Formik validation...
    formik.validateForm().then(errors => {
      if (Object.keys(errors).length > 0) {
        markAllFieldsAsTouched(formik.values, formik.setTouched); // Fields must be touched so Formik will display errors.
        return;
      }
      formik.handleSubmit(e); // Pass to formik onSubmit function.
    })
    .catch(validationError => {
      console.error("Validation failed:", validationError);
    });
  };

  const formikErr = function (formik, fieldName) {
    if (nullOrUndefined(formik) || nullOrUndefined(formik.touched) || nullOrUndefined(formik.errors)) {
      return <></>;
    }
    return (
      <div className="error">
        { formik.touched[fieldName] && formik.errors[fieldName] ? formik.errors[fieldName] : <>&nbsp;</> }
      </div>
    );
  }

  const handleSelectSuggestion = (selected) => {
    formik.setValues({
      ...formik.values,
      gotGeo: true,
      deliveryAddress: selected.deliveryAddress,
      formattedAddress: selected.formattedAddress,
      sourceAddress: '',
      latitude: selected.latitude,
      longitude: selected.longitude,
      confidence: selected.confidence
    });
  };

  const handleClearAddress = () => {
    formik.setValues({
      ...formik.values,
      gotGeo: false,
      deliveryAddress: '',
      formattedAddress: '',
      sourceAddress: '',
      latitude: null,
      longitude: null,
      confidence: null
    });
  };

  const handleInputMutate = (val) => {
    formik.setValues({
      ...formik.values,
      gotGeo: false,
      deliveryAddress: val,
      formattedAddress: '',
      sourceAddress: val,
      latitude: null,
      longitude: null,
      confidence: null
    });
  };

  const formik = useFormik({
    initialValues: initVals,
    validationSchema: validationSchema,
    onSubmit: async (values) =>
    {
      try {
        const url = window.location.origin + "/api/checkout/submit";
        const jsonData = { cart: structuredClone(cart), ...values };
        const options = { headers: { 'Content-Type': 'application/json' } };
        const response = await axiosInstance.post(url, jsonData, options);
        if (guestID) {
          const fn = `${values.firstName} ${values.lastName}`.trim();
          dispatch(setGuest({
            id: guestID,
            firstname: values.firstName,
            lastname: values.lastName,
            fullname: fn,
            email: values.shipEmail
          }));
        }
        await dispatch(clearCart());
        const orderId = response.data?.orderId;
        navigate(orderId ? `/checkoutsuccess?orderId=${orderId}` : "/checkoutsuccess");
      } catch (error) {
        console.error('Error submitting order:', error);
        const errMsg = error.response?.data?.message || (typeof error.response?.data === 'string' ? error.response?.data : 'Failed to submit order. Please check your inputs.');
        setSubmitError(errMsg);
      }
    },
  });

  const formikTextInput = function (fieldName, displayText, fieldType = "text") {
    const val = nullOrUndefined(formik.values[fieldName]) ? '' : formik.values[fieldName];

    return (
      <>
        <InputGroup className="mb-1 checkoutInputs">
          <span className="input-group-text checkoutLabels">{displayText}</span>
          <input
            className="form-control"
            id={fieldName}
            name={fieldName}
            type={fieldType}
            onChange={formik.handleChange}
            value={val}
          />
        </InputGroup>
        <div className="mb-1 text-center">
          {formikErr(formik, fieldName)}
        </div>
      </>
    );
  }

  return (
    <form onSubmit={validateBeforeSubmit}>
      {submitError && <Alert variant="danger" className="mb-3">{submitError}</Alert>}
      {formikTextInput('firstName', "First Name")}
      {formikTextInput('lastName', "Last Name")}

      {/* Geoapify Address Autocomplete text input */}
      <AddressAutocompleteInput
        formik={formik}
        onSelectSuggestion={handleSelectSuggestion}
        onClearAddress={handleClearAddress}
        onMutateInput={handleInputMutate}
      />
      <div className="mb-1 text-center">
        {formikErr(formik, 'deliveryAddress')}
      </div>

      {/* Delivery Notes Textarea Input (max 500 chars) */}
      <InputGroup className="checkoutInputs">
        <span className="input-group-text checkoutLabels deliv-notes">
          Delivery Notes
          &nbsp;
          <i className="bi bi-pen"></i>
        </span>
        <textarea
          className="form-control deliv-notes"
          id="deliveryNotes"
          name="deliveryNotes"
          rows={3}
          maxLength={500}
          placeholder="e.g. Driver instructions (unit/suite details... use key under pot plant... beware of dog)"
          onChange={formik.handleChange}
          value={formik.values.deliveryNotes || ''}
        />
      </InputGroup>

      <div className="mb-1 text-center">
        {formikErr(formik, 'deliveryNotes')}
      </div>

      {formikTextInput('shipEmail', "Email", "email")}

      <div role="group" className="checkoutSubmitBtnGroup btn-group w-100 mt-2">
        <button type="submit" className="btn btn-primary btn-success w-100 py-2 fs-5">Complete Order</button>
      </div>

    </form>
  );
};

export default CheckoutFormik;