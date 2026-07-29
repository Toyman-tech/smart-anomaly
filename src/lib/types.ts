export interface AgroReading {
  airTemp: number;
  humidity: number;
  liquidTemp: number;
  soilMoisture: number;
  edgePrediction: 'NORMAL' | 'ANOMALY';
  lastUpdated: number; // Unix timestamp
}

export type ConnectionSource = 'rtdb' | 'firestore-doc' | 'firestore-col' | 'simulated';
