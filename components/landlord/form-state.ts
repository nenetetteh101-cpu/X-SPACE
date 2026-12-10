export interface LandlordFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

export const INITIAL_LANDLORD_STATE: LandlordFormState = {};
