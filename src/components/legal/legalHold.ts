import { createContext, useContext } from 'react';

/** True while the app is hidden behind the acceptance page. */
export const LegalHoldContext = createContext(false);

export const useLegalHold = () => useContext(LegalHoldContext);
