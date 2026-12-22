import { createContext, useContext, useState } from "react";
import { getStoredUserData } from "../utils/session";

export const driverDataContext = createContext();

function DriverContext({ children }) {
  const userData = getStoredUserData();

  const [driver, setDriver] = useState(
    userData?.type == "driver"
      ? userData.data
      : {
        email: "",
        fullname: {
          firstname: "",
          lastname: "",
        },
        vehicle: {
          color: "",
          number: "",
          capacity: 0,
          type: "",
        },
        rides: [],
        status: "inactive",
      }
  );

  return (
    <driverDataContext.Provider value={{ driver, setDriver }}>
      {children}
    </driverDataContext.Provider>
  );
}

export const useDriver = () => {
  const { driver, setDriver } = useContext(driverDataContext);
  return { driver, setDriver };
};

export default DriverContext;
