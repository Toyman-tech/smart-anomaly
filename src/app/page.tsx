'use client';

import { useState, useEffect, useRef } from 'react';
import { AgroReading, ConnectionSource } from '../lib/types';
import { subscribeToAgroTelemetry } from '../lib/firebase';
import { 
  Thermometer, 
  Droplets, 
  Sprout, 
  Settings, 
  RefreshCw, 
  Database, 
  Cpu, 
  AlertTriangle, 
  CheckCircle,
  HelpCircle,
  Clock,
  Gauge
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [reading, setReading] = useState<AgroReading | null>(null);
  const [source, setSource] = useState<ConnectionSource>('simulated');
  const [history, setHistory] = useState<AgroReading[]>([]);
  const [showSimulator, setShowSimulator] = useState(true);

  // Reference to pass simulator commands back to firebase.ts
  const simulatorControlRef = useRef<((action: 'NORMAL' | 'ANOMALY') => void) | null>(null);

  useEffect(() => {
    setMounted(true);

    const unsubscribe = subscribeToAgroTelemetry((state) => {
      setReading(state.reading);
      setSource(state.source);

      // Append to rolling chart history
      setHistory(prev => {
        // Prevent duplicate logs for the exact same UNIX timestamp
        if (prev.length > 0 && prev[prev.length - 1].lastUpdated === state.reading.lastUpdated) {
          return prev;
        }
        const updated = [...prev, state.reading];
        // Keep last 15-20 readings as requested
        if (updated.length > 20) {
          return updated.slice(updated.length - 20);
        }
        return updated;
      });
    }, simulatorControlRef);

    return () => {
      unsubscribe();
    };
  }, []);

  if (!mounted || !reading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-emerald-500 border-r-2"></div>
          <span className="text-xs font-mono text-zinc-400">Booting AI Smart Agriculture Node...</span>
        </div>
      </div>
    );
  }

  const isAnomaly = reading.edgePrediction === 'ANOMALY';

  // Format UNIX timestamp to local HH:MM:SS
  const formatTime = (unixSecs: number) => {
    const date = new Date(unixSecs * 1000);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  };

  // Trigger manual simulation override
  const handleSimulate = (state: 'NORMAL' | 'ANOMALY') => {
    if (simulatorControlRef.current) {
      simulatorControlRef.current(state);
    }
  };

  // Chart JS Datasets Configuration
  const chartData = {
    labels: history.map(r => formatTime(r.lastUpdated)),
    datasets: [
      {
        label: 'Air Temp (°C)',
        data: history.map(r => r.airTemp),
        borderColor: '#10b981', // Emerald-500
        backgroundColor: 'rgba(16, 185, 129, 0.05)',
        yAxisID: 'yTemp',
        tension: 0.3,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      {
        label: 'Soil Temp (°C)',
        data: history.map(r => r.liquidTemp),
        borderColor: '#84cc16', // Lime-500
        backgroundColor: 'rgba(132, 204, 22, 0.05)',
        yAxisID: 'yTemp',
        tension: 0.3,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      {
        label: 'Soil Moisture (%)',
        data: history.map(r => r.soilMoisture),
        borderColor: '#0284c7', // Sky-600
        backgroundColor: 'rgba(2, 132, 199, 0.05)',
        yAxisID: 'yMoisture',
        tension: 0.3,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      {
        label: 'Humidity (%)',
        data: history.map(r => r.humidity),
        borderColor: '#06b6d4', // Cyan-500
        backgroundColor: 'rgba(6, 182, 212, 0.05)',
        yAxisID: 'yMoisture',
        tension: 0.3,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          color: '#e4e4e7', // Zinc-200
          font: {
            family: 'Geist Sans, system-ui',
            size: 11,
            weight: 'bold' as const
          },
          usePointStyle: true,
          padding: 15
        }
      },
      tooltip: {
        backgroundColor: 'rgba(9, 9, 11, 0.9)',
        titleColor: '#e4e4e7',
        bodyColor: '#a1a1aa',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1,
        padding: 10,
        mode: 'index' as const,
        intersect: false,
      }
    },
    scales: {
      x: {
        grid: {
          color: 'rgba(63, 63, 70, 0.15)',
        },
        ticks: {
          color: '#71717a',
          font: {
            size: 10,
            family: 'monospace'
          }
        }
      },
      yTemp: {
        type: 'linear' as const,
        position: 'left' as const,
        title: {
          display: true,
          text: 'Temperature (°C)',
          color: '#a1a1aa',
          font: {
            size: 10,
            weight: 'bold' as const
          }
        },
        grid: {
          color: 'rgba(63, 63, 70, 0.15)',
        },
        ticks: {
          color: '#a1a1aa',
          callback: (value: any) => `${value}°C`
        }
      },
      yMoisture: {
        type: 'linear' as const,
        position: 'right' as const,
        title: {
          display: true,
          text: 'Moisture / Humidity (%)',
          color: '#a1a1aa',
          font: {
            size: 10,
            weight: 'bold' as const
          }
        },
        grid: {
          drawOnChartArea: false, // Prevents dual gridlines collision
        },
        ticks: {
          color: '#a1a1aa',
          callback: (value: any) => `${value}%`
        }
      }
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      
      {/* 1. HEADER SECTION */}
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center px-6 py-4 border-b border-zinc-900 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-40 gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-950/30 border border-emerald-900/50 rounded-xl text-emerald-500">
            <Sprout size={20} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-zinc-100">AI Smart Agriculture Node</h1>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest block mt-0.5">
              IoT Telemetry & Edge Inference
            </span>
          </div>
        </div>

        {/* Database Status Monitor */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 border border-zinc-850 rounded-xl bg-zinc-900/40 text-[10px] font-mono text-zinc-400">
            <Database size={12} className="text-zinc-500" />
            <span>DB Configured:</span>
            <span className="flex items-center gap-1.5 font-bold text-zinc-200">
              <span className={`h-1.5 w-1.5 rounded-full ${source === 'rtdb' ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 'bg-zinc-600'}`}></span> RTDB
              <span className={`h-1.5 w-1.5 rounded-full ${(source === 'firestore-doc' || source === 'firestore-col') ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 'bg-zinc-600'}`}></span> Firestore
            </span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 border border-zinc-850 rounded-xl bg-zinc-900/40 text-[10px] font-mono">
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                source === 'simulated' ? 'bg-amber-400' : 'bg-emerald-400'
              }`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${
                source === 'simulated' ? 'bg-amber-500' : 'bg-emerald-500'
              }`}></span>
            </span>
            <span className="text-zinc-300 font-bold uppercase">
              {source === 'simulated' ? 'Simulation Feed' : `Live Link: ${source.toUpperCase()}`}
            </span>
          </div>
        </div>
      </header>

      {/* 2. SYSTEM STATUS BANNER */}
      <div className="px-6 pt-4">
        {isAnomaly ? (
          <div className="w-full rounded-2xl border border-red-900/50 bg-gradient-to-r from-red-950/70 to-red-900/30 p-4 text-center shadow-lg shadow-red-950/15 animate-pulse-ring">
            <div className="flex items-center justify-center gap-2 text-red-400">
              <AlertTriangle className="h-5 w-5 animate-bounce" />
              <span className="text-sm font-bold uppercase tracking-wider">
                ⚠️ ANOMALY DETECTED: Inspect Crop Environment
              </span>
            </div>
            <p className="text-[10px] text-red-500/80 font-mono mt-1">
              Telemetry readings deviate from greenhouse biological safety baselines. Edge inference triggered alarm.
            </p>
          </div>
        ) : (
          <div className="w-full rounded-2xl border border-emerald-900/50 bg-gradient-to-r from-emerald-950/50 to-emerald-900/20 p-4 text-center shadow-md">
            <div className="flex items-center justify-center gap-2 text-emerald-400">
              <CheckCircle className="h-5 w-5" />
              <span className="text-sm font-bold uppercase tracking-wider">
                System Status: NORMAL
              </span>
            </div>
            <p className="text-[10px] text-emerald-500/80 font-mono mt-1">
              Greenhouse atmosphere and substrate readings within bounds. Edge inference status: Nominal.
            </p>
          </div>
        )}
      </div>

      {/* MAIN CONTAINER */}
      <main className="flex-1 p-6 space-y-6">
        
        {/* 3. DATA METRIC CARDS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Card 1: Air Temperature */}
          <div className="glass-card rounded-2xl p-5 border border-zinc-900 relative overflow-hidden transition-all duration-300 hover:border-zinc-800">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Air Temperature</p>
                <h3 className="text-2xl font-bold text-zinc-100 mt-1">{reading.airTemp.toFixed(1)} <span className="text-zinc-400 text-sm font-normal">°C</span></h3>
              </div>
              <div className="p-2.5 bg-orange-950/20 border border-orange-900/30 rounded-xl text-orange-400">
                <Thermometer size={18} />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-[10px] font-mono">
              <span className="text-zinc-500">Normal Range: 20 - 32°C</span>
              <span className={reading.airTemp > 32 || reading.airTemp < 20 ? 'text-red-400 font-bold' : 'text-emerald-500'}>
                {reading.airTemp > 32 ? 'High' : reading.airTemp < 20 ? 'Low' : 'Optimal'}
              </span>
            </div>
            <div className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-orange-500/60 to-transparent" style={{ width: `${Math.min(100, Math.max(0, (reading.airTemp / 40) * 100))}%` }}></div>
          </div>

          {/* Card 2: Humidity */}
          <div className="glass-card rounded-2xl p-5 border border-zinc-900 relative overflow-hidden transition-all duration-300 hover:border-zinc-800">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Humidity</p>
                <h3 className="text-2xl font-bold text-zinc-100 mt-1">{reading.humidity.toFixed(1)} <span className="text-zinc-400 text-sm font-normal">%</span></h3>
              </div>
              <div className="p-2.5 bg-cyan-950/20 border border-cyan-900/30 rounded-xl text-cyan-400">
                <Droplets size={18} />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-[10px] font-mono">
              <span className="text-zinc-500">Normal Range: 40 - 75%</span>
              <span className={reading.humidity > 75 || reading.humidity < 40 ? 'text-red-400 font-bold' : 'text-emerald-500'}>
                {reading.humidity > 75 ? 'High' : reading.humidity < 40 ? 'Low' : 'Optimal'}
              </span>
            </div>
            <div className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-cyan-500/60 to-transparent" style={{ width: `${reading.humidity}%` }}></div>
          </div>

          {/* Card 3: Soil/Liquid Temperature */}
          <div className="glass-card rounded-2xl p-5 border border-zinc-900 relative overflow-hidden transition-all duration-300 hover:border-zinc-800">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Soil Temperature</p>
                <h3 className="text-2xl font-bold text-zinc-100 mt-1">{reading.liquidTemp.toFixed(1)} <span className="text-zinc-400 text-sm font-normal">°C</span></h3>
              </div>
              <div className="p-2.5 bg-lime-950/20 border border-lime-900/30 rounded-xl text-lime-400">
                <Gauge size={18} />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-[10px] font-mono">
              <span className="text-zinc-500">Normal Range: 18 - 28°C</span>
              <span className={reading.liquidTemp > 28 || reading.liquidTemp < 18 ? 'text-red-400 font-bold' : 'text-emerald-500'}>
                {reading.liquidTemp > 28 ? 'Warm' : reading.liquidTemp < 18 ? 'Cool' : 'Optimal'}
              </span>
            </div>
            <div className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-lime-500/60 to-transparent" style={{ width: `${Math.min(100, Math.max(0, (reading.liquidTemp / 35) * 100))}%` }}></div>
          </div>

          {/* Card 4: Soil Moisture */}
          <div className="glass-card rounded-2xl p-5 border border-zinc-900 relative overflow-hidden transition-all duration-300 hover:border-zinc-800">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Soil Moisture</p>
                <h3 className="text-2xl font-bold text-zinc-100 mt-1">{reading.soilMoisture.toFixed(1)} <span className="text-zinc-400 text-sm font-normal">%</span></h3>
              </div>
              <div className="p-2.5 bg-emerald-950/20 border border-emerald-900/30 rounded-xl text-emerald-400">
                <Sprout size={18} />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-[10px] font-mono">
              <span className="text-zinc-500">Normal Range: 30 - 65%</span>
              <span className={reading.soilMoisture > 65 || reading.soilMoisture < 25 ? 'text-red-400 font-bold' : 'text-emerald-500'}>
                {reading.soilMoisture < 25 ? 'Dry Soil' : reading.soilMoisture > 65 ? 'Saturated' : 'Optimal'}
              </span>
            </div>
            <div className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-emerald-500/60 to-transparent" style={{ width: `${reading.soilMoisture}%` }}></div>
          </div>

        </section>

        {/* 4. ROLLING LIVE CHART */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          <div className="lg:col-span-8 glass-card border border-zinc-900 rounded-3xl p-5 md:p-6 flex flex-col h-[380px]">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-xs font-bold text-zinc-200">Historical Signal Trends</h3>
                <p className="text-[9px] font-sans text-zinc-500 mt-0.5">Rolling graph showing last 15-20 live telemetry readings</p>
              </div>
              <div className="flex items-center gap-1 text-[9px] font-mono text-zinc-400">
                <Clock size={11} className="text-zinc-500" />
                <span>Interval: ~4s</span>
              </div>
            </div>
            <div className="flex-1 min-h-0 relative">
              {history.length < 2 ? (
                <div className="absolute inset-0 flex items-center justify-center text-zinc-500 text-xs font-mono">
                  Awaiting sensor telemetry packets... (Incoming {history.length}/2)
                </div>
              ) : (
                <Line data={chartData} options={chartOptions} />
              )}
            </div>
          </div>

          {/* 5. SIMULATOR PANEL */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            
            {showSimulator && (
              <div className="glass-card border border-zinc-900 rounded-3xl p-5 md:p-6 flex flex-col justify-between h-[380px] bg-zinc-950/40">
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                      <Settings size={14} className="text-zinc-400" />
                      Greenhouse Simulator
                    </h3>
                    <span className="text-[9px] font-mono px-2 py-0.5 bg-zinc-900 border border-zinc-800 text-zinc-400 rounded-full">
                      Control Deck
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-400 leading-relaxed">
                    Test the AI Smart Agriculture dashboard features instantly by forcing telemetry events. The Edge Prediction model will evaluate the input and update the alert banner in real-time.
                  </p>

                  <div className="space-y-3 mt-5">
                    {/* Simulate Normal */}
                    <button
                      onClick={() => handleSimulate('NORMAL')}
                      className={`w-full py-2.5 px-4 rounded-xl text-[10px] font-bold tracking-wider font-mono border transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 ${
                        !isAnomaly && source === 'simulated'
                          ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-400 shadow-sm shadow-emerald-900/20'
                          : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700 text-zinc-300'
                      }`}
                    >
                      <CheckCircle size={12} />
                      FORCE NORMAL INFRASTRUCTURE
                    </button>

                    {/* Simulate Anomaly */}
                    <button
                      onClick={() => handleSimulate('ANOMALY')}
                      className={`w-full py-2.5 px-4 rounded-xl text-[10px] font-bold tracking-wider font-mono border transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 ${
                        isAnomaly && source === 'simulated'
                          ? 'bg-red-950/40 border-red-500/60 text-red-400 shadow-sm shadow-red-900/20'
                          : 'bg-zinc-900/60 border-zinc-800 hover:border-red-900/30 text-zinc-300 hover:text-red-300'
                      }`}
                    >
                      <AlertTriangle size={12} className={isAnomaly ? 'animate-bounce' : ''} />
                      FORCE ANOMALY INFRASTRUCTURE
                    </button>
                  </div>
                </div>

                <div className="border-t border-zinc-900 pt-4 mt-4 text-[9px] text-zinc-500 space-y-1.5">
                  <div className="flex justify-between">
                    <span>Active Endpoint:</span>
                    <span className="font-mono text-zinc-400">status/current</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Telemetry Packet Size:</span>
                    <span className="font-mono text-zinc-400">~120 bytes</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Edge Prediction Model:</span>
                    <span className="font-mono text-emerald-500">Active</span>
                  </div>
                </div>
              </div>
            )}

          </div>

        </section>

      </main>

      {/* FOOTER & TIMESTAMPS */}
      <footer className="mt-auto px-6 py-4 border-t border-zinc-900 bg-zinc-950 flex flex-col sm:flex-row justify-between items-center gap-3 text-[10px] font-mono text-zinc-500">
        <div className="flex items-center gap-1.5">
          <Clock size={12} />
          <span>Last synced: <span className="text-zinc-300 font-bold">{formatTime(reading.lastUpdated)}</span></span>
        </div>
        <div className="flex items-center gap-1">
          <span>Node ID: </span>
          <span className="text-zinc-400 font-bold select-all">node-agro-detection-01</span>
          <span className="text-zinc-700">|</span>
          <span>Project:</span>
          <span className="text-zinc-400">ai-based-anomaly-detection</span>
        </div>
      </footer>

    </div>
  );
}
