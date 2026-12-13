import { LinkedSheetConfig } from './googleSheetsService';
import { PIData } from '../types/tc';

// Firebase / Cloud Firestore connections are turned off.
// All persistence uses localStorage and optional local SQL Server Express.
export const IS_FIRESTORE_ENABLED = false;
export const db = null;

export const saveLinkedSheetToFirestore = async (_config: LinkedSheetConfig | null): Promise<void> => {
  return;
};

export const fetchLinkedSheetFromFirestore = async (): Promise<LinkedSheetConfig | null> => {
  return null;
};

export const savePIDataToFirestore = async (_piList: PIData[]): Promise<void> => {
  return;
};

export const fetchPIDataFromFirestore = async (): Promise<PIData[] | null> => {
  return null;
};
