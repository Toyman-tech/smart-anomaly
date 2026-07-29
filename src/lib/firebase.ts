import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase, ref, onValue } from 'firebase/database';
import { getFirestore, doc, onSnapshot, collection, query, orderBy, limit, onSnapshotsInSync } from 'firebase/firestore';
import { AgroReading, ConnectionSource } from './types';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyB_-KEDL3awQTzkflvHnHZTwxJ8LTe7Qe0",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "ai-based-anomaly-detection.firebaseapp.com",
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://ai-based-anomaly-detection-default-rtdb.firebaseio.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "ai-based-anomaly-detection",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "ai-based-anomaly-detection.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "722452785968",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:722452785968:web:e590fcebbd98f66fafb6f5",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-966V82SRJE"
};

// Initialize Firebase
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Services
export const rtdb = getDatabase(app);
export const firestore = getFirestore(app);

/**
 * Resilient parser that extracts agricultural telemetry fields,
 * accommodating variations in case, alternate naming, and timestamps.
 */
export function parseAgroReading(data: any): AgroReading | null {
  if (!data) return null;

  // Air Temperature
  const airTemp = Number(data.airTemp !== undefined ? data.airTemp : (data.air_temp !== undefined ? data.air_temp : 25.0));

  // Humidity
  const humidity = Number(data.humidity !== undefined ? data.humidity : 60.0);

  // Liquid Temp (sometimes called soilTemp)
  const liquidTemp = Number(
    data.liquidTemp !== undefined 
      ? data.liquidTemp 
      : (data.liquid_temp !== undefined 
          ? data.liquid_temp 
          : (data.soilTemp !== undefined 
              ? data.soilTemp 
              : (data.soil_temp !== undefined ? data.soil_temp : 22.0)))
  );

  // Soil Moisture
  const soilMoisture = Number(
    data.soilMoisture !== undefined 
      ? data.soilMoisture 
      : (data.soil_moisture !== undefined ? data.soil_moisture : 45.0)
  );

  // Edge Prediction (NORMAL or ANOMALY)
  let rawPrediction = String(data.edgePrediction || data.edge_prediction || 'NORMAL').toUpperCase();
  const edgePrediction: 'NORMAL' | 'ANOMALY' = rawPrediction.includes('ANOMALY') ? 'ANOMALY' : 'NORMAL';

  // Last Updated timestamp (Unix Timestamp in seconds)
  let lastUpdated = Number(data.lastUpdated !== undefined ? data.lastUpdated : (data.last_updated !== undefined ? data.last_updated : 0));
  if (!lastUpdated) {
    lastUpdated = Math.floor(Date.now() / 1000);
  } else if (lastUpdated > 999999999999) {
    // If timestamp is in milliseconds, convert to seconds
    lastUpdated = Math.floor(lastUpdated / 1000);
  }

  return {
    airTemp,
    humidity,
    liquidTemp,
    soilMoisture,
    edgePrediction,
    lastUpdated
  };
}



export interface AgroTelemetryState {
  reading: AgroReading;
  source: ConnectionSource;
}

/**
 * Subscribes to agricultural telemetry from multiple database endpoints.
 * Automatically manages listeners and falls back to a mock simulation if there's no data.
 */
export function subscribeToAgroTelemetry(
  callback: (state: AgroTelemetryState) => void,
  simulatorControlRef?: { current: ((action: 'NORMAL' | 'ANOMALY') => void) | null }
): () => void {
  let activeSource: ConnectionSource | null = null;
  let simulatedTimer: NodeJS.Timeout | null = null;

  // Current state cache to prevent redundant updates
  let currentReading: AgroReading = {
    airTemp: 24.5,
    humidity: 58.2,
    liquidTemp: 21.3,
    soilMoisture: 48.6,
    edgePrediction: 'NORMAL',
    lastUpdated: Math.floor(Date.now() / 1000)
  };

  const updateState = (reading: AgroReading, source: ConnectionSource) => {
    // If a live database source succeeds, override the simulated mode
    if (source !== 'simulated' && activeSource === 'simulated') {
      if (simulatedTimer) {
        clearInterval(simulatedTimer);
        simulatedTimer = null;
      }
    }
    
    // Accept updates from the active live source, or set active if first live data
    if (!activeSource || activeSource === 'simulated' || source === activeSource || source !== 'simulated') {
      activeSource = source;
      currentReading = reading;
      callback({ reading, source });
    }
  };

  // --- 1. Realtime Database subscription (path: status/current) ---
  let unsubRtdb = () => {};
  try {
    const currentRef = ref(rtdb, 'status/current');
    const unsub = onValue(currentRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        const parsed = parseAgroReading(val);
        if (parsed) {
          updateState(parsed, 'rtdb');
        }
      }
    }, (err) => {
      console.warn('[AgroTelemetry] RTDB connection error or permission denied:', err.message);
    });
    unsubRtdb = unsub;
  } catch (e: any) {
    console.warn('[AgroTelemetry] RTDB listener initialization failed:', e.message);
  }

  // --- 2. Firestore Document subscription (path: status/current) ---
  let unsubFirestoreDoc = () => {};
  try {
    const docRef = doc(firestore, 'status', 'current');
    const unsub = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const parsed = parseAgroReading(docSnap.data());
        if (parsed) {
          updateState(parsed, 'firestore-doc');
        }
      }
    }, (err) => {
      console.warn('[AgroTelemetry] Firestore Doc listener error or permission denied:', err.message);
    });
    unsubFirestoreDoc = unsub;
  } catch (e: any) {
    console.warn('[AgroTelemetry] Firestore Doc listener initialization failed:', e.message);
  }

  // --- 3. Firestore Collection subscription (path: status, ordered by lastUpdated desc) ---
  let unsubFirestoreCol = () => {};
  try {
    const statusCol = collection(firestore, 'status');
    // Try querying the latest telemetry document in case status is a collection rather than a single doc
    const latestQuery = query(statusCol, orderBy('lastUpdated', 'desc'), limit(1));
    const unsub = onSnapshot(latestQuery, (snapshot) => {
      if (!snapshot.empty) {
        const docSnap = snapshot.docs[0];
        const parsed = parseAgroReading(docSnap.data());
        if (parsed) {
          updateState(parsed, 'firestore-col');
        }
      }
    }, (err) => {
      console.warn('[AgroTelemetry] Firestore collection query listener error:', err.message);
    });
    unsubFirestoreCol = unsub;
  } catch (e: any) {
    console.warn('[AgroTelemetry] Firestore collection query initialization failed:', e.message);
  }

  // --- 4. Simulated Fallback ---
  // Start simulation initially. If live database snapshots arrive, they will override this.
  activeSource = 'simulated';
  
  const generateSimulatedData = (forcePrediction?: 'NORMAL' | 'ANOMALY') => {
    const isAnomaly = forcePrediction 
      ? forcePrediction === 'ANOMALY' 
      : (currentReading.edgePrediction === 'ANOMALY' ? Math.random() > 0.15 : Math.random() > 0.96);

    let airTemp, humidity, liquidTemp, soilMoisture;

    if (isAnomaly) {
      // Crop anomaly simulation: heatwave or soil dryness
      const type = Math.random() > 0.5 ? 'drought' : 'heat';
      if (type === 'drought') {
        airTemp = 31.2 + Math.random() * 3.5;
        humidity = 35.0 - Math.random() * 8;
        liquidTemp = 27.5 + Math.random() * 2.0;
        soilMoisture = 14.5 - Math.random() * 4; // dangerously dry
      } else {
        airTemp = 36.8 + Math.random() * 4.2; // heat dome
        humidity = 48.0 + Math.random() * 12;
        liquidTemp = 30.1 + Math.random() * 3.0;
        soilMoisture = 32.0 - Math.random() * 5;
      }
    } else {
      // Normal greenhouse diurnal baseline fluctuation
      const timeOfHr = (Date.now() / 60000) % 60; // 0 to 60 min loop
      const tempSin = Math.sin((timeOfHr / 60) * Math.PI * 2);
      
      airTemp = 24.5 + tempSin * 3.0 + (Math.random() - 0.5) * 0.4;
      humidity = 62.0 - tempSin * 8.0 + (Math.random() - 0.5) * 0.8;
      liquidTemp = 21.5 + tempSin * 1.5 + (Math.random() - 0.5) * 0.2;
      soilMoisture = 48.5 - (timeOfHr / 60) * 2.0 + (Math.random() - 0.5) * 0.3; // slowly dries
    }

    const updated: AgroReading = {
      airTemp: parseFloat(airTemp.toFixed(1)),
      humidity: parseFloat(humidity.toFixed(1)),
      liquidTemp: parseFloat(liquidTemp.toFixed(1)),
      soilMoisture: parseFloat(soilMoisture.toFixed(1)),
      edgePrediction: isAnomaly ? 'ANOMALY' : 'NORMAL',
      lastUpdated: Math.floor(Date.now() / 1000)
    };

    updateState(updated, 'simulated');
  };

  // Immediate first emit
  generateSimulatedData('NORMAL');

  // Interval execution for simulated telemetry (every 4 seconds)
  simulatedTimer = setInterval(() => {
    if (activeSource === 'simulated') {
      generateSimulatedData();
    }
  }, 4000);

  // Link simulator control ref if provided, enabling manual UI override triggers
  if (simulatorControlRef) {
    simulatorControlRef.current = (action: 'NORMAL' | 'ANOMALY') => {
      generateSimulatedData(action);
    };
  }

  // Cleanup all listeners and intervals
  return () => {
    unsubRtdb();
    unsubFirestoreDoc();
    unsubFirestoreCol();
    if (simulatedTimer) {
      clearInterval(simulatedTimer);
    }
  };
}

