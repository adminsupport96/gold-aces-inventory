import { describe, expect, it } from "vitest";
import { addressIn, datesIn, idExpires, nameIn, nameOnCard, readSellerId } from "@/lib/docs/seller-id";

describe("reading the seller's ID", () => {
  it("knows a driver's license, its number and its expiry (the latest date)", () => {
    const r = readSellerId(["REPUBLIC OF THE PHILIPPINES", "LAND TRANSPORTATION OFFICE", "DRIVER'S LICENSE", "DELA CRUZ, JUAN PEREZ", "1985/03/14", "N01-12-345678", "Expiration Date 2031/03/14"], "JUAN P DELA CRUZ");
    expect(r).toEqual({ idType: "Driver's license", idNo: "N01-12-345678", expiry: "2031-03-14", name: null, address: null, nameCut: false, nameMatches: true });
  });
  it("knows a PhilSys ID, which has no expiry", () => {
    const r = readSellerId(["PAMBANSANG PAGKAKAKILANLAN", "Philippine Identification Card", "1234-5678-9012-3456", "SANTOS", "MARIA", "JANUARY 02, 1990"], "PEDRO REYES");
    expect(r).toEqual({ idType: "PhilSys ID / ePhilID", idNo: "1234-5678-9012-3456", expiry: null, name: null, address: null, nameCut: false, nameMatches: false });
  });
  it("tells a UMID from an SSS card", () => {
    expect(readSellerId(["SOCIAL SECURITY SYSTEM", "UNIFIED MULTI-PURPOSE ID", "CRN-0111-2345678-9"]).idType).toBe("UMID");
    expect(readSellerId(["SOCIAL SECURITY SYSTEM", "SS No. 34-1234567-8"])).toMatchObject({ idType: "SSS Digitized ID", idNo: "34-1234567-8", nameMatches: null });
  });
  it("reads a passport's dates written with the month in words", () => {
    expect(datesIn("14 MAR 1985\n02 FEB/FEB 2024\n01 FEB/FEB 2034")).toEqual(["1985-03-14", "2024-02-02", "2034-02-01"]);
    expect(readSellerId(["PASAPORTE PASSPORT", "P1234567A", "14 MAR 1985", "01 FEB 2034"]).expiry).toBe("2034-02-01");
  });
  it("gives nothing for a card it does not know", () => {
    expect(readSellerId(["BARANGAY CLEARANCE"])).toEqual({ idType: null, idNo: null, expiry: null, name: null, address: null, nameCut: false, nameMatches: null });
  });
  it("reads a license whose header the hologram hides, once its type is chosen (21 Dec 2026)", () => {
    const lines = ["REPUBLIC OF THE PHILIPPINES", "DEPARTMENT OF TRANSPGRTATIGN", "LAND TRANSPORTATIGN GFFICE", "DRIVEr'S iCEnSE", "Last Name. First Nane. Middle Name",
      "FUENTES, MYKA SHYNE BACALSO", "Nationality Sex Date of Birth Weight (kg) Height(m)", "PHL F 2000/05/05 58 1.51", "License No. Expiration Date Agency Code", "G11-25-006825 2030/05/05 G11"];
    expect(readSellerId(lines).idType).toBeNull(); // the words alone do not say it
    expect(readSellerId(lines, "FUENTES, MYKA SHYNE BACALSO", "Driver's license")).toEqual({ idType: "Driver's license", idNo: "G11-25-006825", expiry: "2030-05-05", name: "FUENTES, MYKA SHYNE BACALSO", address: null, nameCut: false, nameMatches: true });
    expect(readSellerId(lines, "", "DRIVER'S LICENSE").idNo).toBe("G11-25-006825"); // the seller's form saves it in capitals
  });
  it("takes the name under PhilSys's three labels, and none from a line that is not a name", () => {
    expect(nameIn(["Apelyido/Last Name", "SANTOS", "Mga Pangalan/Given Names", "MARIA LUZ", "Gitnang Apelyido/Middle Name", "REYES"]).name).toBe("SANTOS, MARIA LUZ REYES");
    expect(nameIn(["Name", "2000/05/05"]).name).toBeNull();
  });
  it("knows the Voter's, Alien and Postal IDs; under Others the latest date is the expiry", () => {
    expect(readSellerId(["COMMISSION ON ELECTIONS", "VOTER'S IDENTIFICATION CARD"]).idType).toBe("Voter's ID");
    expect(readSellerId(["BUREAU OF IMMIGRATION", "ACR I-CARD"]).idType).toBe("Alien ID (ACR I-Card)");
    expect(readSellerId(["PHLPOST", "POSTAL IDENTITY CARD"]).idType).toBe("Postal ID");
    expect(readSellerId(["BARANGAY ID", "2020/01/02", "2027/01/02"], "", "Barangay ID")).toMatchObject({ idType: null, expiry: "2027-01-02" });
  });
  it("reads the owner's samples (21 Dec 2026; names and numbers made up, layout as the reader gave it)", () => {
    const philsys = ["REPUBLIKA NG PILIPINAS", "PAMBANSANG PAGKAKAKILANLAN", "Philippine Identification Card", "1234-5678-9012-3456", "Apelyido/Last Name", "DELA CRUZ",
      "Mga Pangalan/Given Names", "JUAN MIGUEL", "Gitnang Apelyido/Middle Name", "PEREZ", "Retsa ng Kapanganakan/Date of Birth", "MAY 05, 2000", "Tirahan/Address", "IBABAO, CEBU"];
    expect(readSellerId(philsys, "", "PhilSys ID / ePhilID")).toEqual({ idType: "PhilSys ID / ePhilID", idNo: "1234-5678-9012-3456", expiry: null, name: "DELA CRUZ, JUAN MIGUEL PEREZ", address: "IBABAO, CEBU", nameCut: false, nameMatches: null });
    const prc = ["PROFESSIONAL REGULATION COMMISSION", "PROFESSIONAL IDENTIFICATION CARD", "PSYCHOMETRICIAN", "LAST NAME", "DELA CRUZ", "FIRST NAME", "JUAN MIGUEL",
      "MIDDLE NAME", "PEREZ", "REGISTRATION NO.", "0012345", "REGISTRATION DATE", "VALID UNTIL", "12/09/2024", "05/05/2027"];
    expect(readSellerId(prc, "", "PRC card")).toEqual({ idType: "PRC card", idNo: "0012345", expiry: "2027-05-05", name: "DELA CRUZ, JUAN MIGUEL PEREZ", address: null, nameCut: false, nameMatches: null });
    const passport = ["PILIPINAS", "PASAPORTE", "REPUBLIKA NG PILIPINAS | REPUBLIC OF THE PHILIPPINES", "Pasaporte big/Possport.no", "PASSPORT", "P", "PHL", "P1234567A",
      "Apelyido/Surome", "DELA CRUZ", "Pangalan/ Given nomes", "JUAN MIGUEL", "Panggitnang ape", "PEREZ", "05 MAY 2000", "n/Date of birth", "29 APR 2025", "28 APR 2035", "Bisa/Vald onti"];
    expect(readSellerId(passport, "JUAN PEREZ DELA CRUZ", "Passport")).toEqual({ idType: "Passport", idNo: "P1234567A", expiry: "2035-04-28", name: "DELA CRUZ, JUAN MIGUEL PEREZ", address: null, nameCut: false, nameMatches: true });
    // the glare cuts the license's name: none is given, the person is told to retake the photo
    const license = ["REPUBLIC OF THE PHI", "LAND TRANSPOR ATION", "DRIVER'S", "Last Name. Firs", "DELA CRUZ, JU", "Nationality", "Sex", "PHL", "Name", "MIGUEL PEREZ",
      "2000/05/05", "License No.", "Expiration Date", "G11-25-001234", "2030/05/05", "Agency Code", "G11"];
    expect(readSellerId(license, "JUAN MIGUEL PEREZ DELA CRUZ", "Driver's license")).toEqual({ idType: "Driver's license", idNo: "G11-25-001234", expiry: "2030-05-05", name: null, address: null, nameCut: true, nameMatches: null });
  });
  it("takes the address under its label, on two lines when it goes on with a comma (the owner's license and PhilSys)", () => {
    expect(addressIn(["Height(m)", "1.51", "Address", "IBABAO, MARIGONDON, LAPU-LAPU CITY", "(OPON), CEBU, 6015", "License No.", "Expiration Date"])).toBe("IBABAO, MARIGONDON, LAPU-LAPU CITY (OPON), CEBU, 6015");
    expect(addressIn(["Tirahan/Address", "IBABAO, MARIGONDON, CITY OF LAPU-LAPU, CEBU", "PHL"])).toBe("IBABAO, MARIGONDON, CITY OF LAPU-LAPU, CEBU");
    expect(addressIn(["Address", "License No."])).toBeNull();
    expect(addressIn(["PASSPORT", "P1234567A"])).toBeNull();
    expect(addressIn(["NAME:-", "ADDRESS: -", "TEL. NO.: -"])).toBeNull(); // the license's back
  });
  it("matches the owner's whole words only", () => {
    expect(nameOnCard("CRUZANA, JUANITO", "JUAN CRUZ")).toBe(false);
    expect(idExpires("UMID")).toBe(false);
    expect(idExpires("Others")).toBe(true);
  });
});
