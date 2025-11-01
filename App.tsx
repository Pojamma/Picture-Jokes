
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { analyzeImageAndGetJokes, getSpeech } from './services/geminiService';
import { decode, decodeAudioData } from './utils/audioUtils';
import { JokeResponse, AppState } from './types';
import { MicIcon, CameraIcon, StopIcon } from './components/icons';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [jokes, setJokes] = useState<string[]>([]);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);

  useEffect(() => {
    async function setupCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error("Error accessing camera:", err);
        setErrorMessage("Could not access camera. Please check permissions and refresh.");
        setAppState(AppState.ERROR);
      }
    }
    setupCamera();

    // Initialize AudioContext on first user interaction (handled by button click)
    return () => {
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
      audioContextRef.current?.close();
    };
  }, []);
  
  const initializeAudioContext = () => {
    if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
  }

  const playAudioQueue = useCallback(async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    
    isPlayingRef.current = true;
    setAppState(AppState.SPEAKING);

    const audioDataB64 = audioQueueRef.current.shift();
    if (audioDataB64 && audioContextRef.current) {
        try {
            const audioBytes = decode(audioDataB64);
            const audioBuffer = await decodeAudioData(audioBytes, audioContextRef.current, 24000, 1);
            const source = audioContextRef.current.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(audioContextRef.current.destination);
            source.start();
            source.onended = () => {
                isPlayingRef.current = false;
                if (audioQueueRef.current.length > 0) {
                    playAudioQueue();
                } else {
                    setAppState(AppState.IDLE);
                }
            };
        } catch (error) {
            console.error("Error playing audio:", error);
            setErrorMessage("Failed to play audio response.");
            setAppState(AppState.ERROR);
            isPlayingRef.current = false;
        }
    } else {
      isPlayingRef.current = false;
    }
}, []);

  const speak = useCallback(async (text: string) => {
    try {
      const audioB64 = await getSpeech(text);
      audioQueueRef.current.push(audioB64);
      playAudioQueue();
    } catch (error) {
      console.error("TTS Error:", error);
      setErrorMessage("Sorry, I'm having trouble speaking right now.");
      setAppState(AppState.ERROR);
    }
  }, [playAudioQueue]);


  const handleCaptureAndAnalyze = useCallback(async () => {
    initializeAudioContext();
    if (!videoRef.current || !canvasRef.current) return;
    
    setAppState(AppState.LOADING);
    setJokes([]);
    setErrorMessage(null);

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageDataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setCapturedImage(imageDataUrl);

        try {
            const base64Data = imageDataUrl.split(',')[1];
            speak("Let me see... I'm cooking up some jokes for you!");
            const result: JokeResponse = await analyzeImageAndGetJokes(base64Data);
            setJokes(result.jokes);
            
            const jokesText = "Okay, here they are! " + result.jokes.join('... ');
            speak(jokesText);

        } catch (error) {
            console.error("Analysis Error:", error);
            const friendlyError = "I'm having trouble thinking of jokes right now. Maybe show me something else?";
            setErrorMessage(friendlyError);
            speak(friendlyError);
            setAppState(AppState.ERROR);
        }
    }
  }, [speak]);

  const renderJokes = () => {
    if (jokes.length === 0) return null;

    return (
      <div className="bg-gray-800 bg-opacity-80 p-6 rounded-lg shadow-lg w-full max-w-md mx-auto animate-fade-in">
        <h2 className="text-2xl font-bold text-cyan-300 mb-4 text-center">Here are your jokes!</h2>
        <ul className="space-y-3 text-lg">
          {jokes.map((joke, index) => (
            <li key={index} className="p-3 bg-gray-700 rounded-md shadow">
              <span className="text-cyan-400 mr-2">{index + 1}.</span>{joke}
            </li>
          ))}
        </ul>
      </div>
    );
  };
  
  const getButtonState = () => {
    switch(appState) {
        case AppState.LOADING:
            return { text: "Analyzing...", disabled: true, Icon: CameraIcon, className: "animate-pulse" };
        case AppState.SPEAKING:
            return { text: "Telling Jokes...", disabled: true, Icon: MicIcon, className: "animate-ping" };
        case AppState.IDLE:
        case AppState.ERROR:
            return { text: "Take Picture & Tell Jokes", disabled: false, Icon: CameraIcon, className: "hover:bg-cyan-500" };
        default:
            return { text: "Take Picture", disabled: false, Icon: CameraIcon, className: "hover:bg-cyan-500" };
    }
  }
  
  const buttonState = getButtonState();

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-4xl mx-auto flex flex-col items-center">
        <header className="text-center mb-6">
          <h1 className="text-4xl md:text-5xl font-bold text-cyan-300 tracking-wider">Vision Joke Bot</h1>
          <p className="text-lg text-gray-400 mt-2">Show me anything and I'll make you laugh!</p>
        </header>

        <div className="relative w-full aspect-video bg-black rounded-lg shadow-2xl overflow-hidden mb-6 border-4 border-gray-700">
          <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {appState === AppState.LOADING && (
            <div className="absolute inset-0 bg-black bg-opacity-70 flex flex-col items-center justify-center space-y-4">
              <div className="w-16 h-16 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xl text-white">Finding the funny...</p>
            </div>
          )}
        </div>
        
        {errorMessage && (
            <div className="bg-red-500 bg-opacity-80 p-4 rounded-md text-center mb-4 w-full max-w-md">
                <p>{errorMessage}</p>
            </div>
        )}

        <div className="flex flex-col md:flex-row items-center justify-center gap-6 w-full">
            {capturedImage && (
                <div className="w-full md:w-1/3 p-2 bg-gray-800 rounded-lg">
                    <h3 className="text-center mb-2 text-gray-300">Last Capture</h3>
                    <img src={capturedImage} alt="Captured" className="rounded-md w-full" />
                </div>
            )}
            <div className={`w-full ${capturedImage ? 'md:w-2/3' : 'md:w-full'}`}>
              {renderJokes()}
            </div>
        </div>
        
      </div>
      <footer className="fixed bottom-0 left-0 right-0 bg-gray-900 bg-opacity-80 p-4 flex justify-center">
        <button
          onClick={handleCaptureAndAnalyze}
          disabled={buttonState.disabled}
          className={`flex items-center justify-center gap-3 px-8 py-4 rounded-full text-xl font-bold transition-all duration-300 shadow-lg transform hover:scale-105 ${buttonState.disabled ? 'bg-gray-600 cursor-not-allowed' : 'bg-cyan-600'} ${buttonState.className}`}
        >
          <buttonState.Icon className="w-7 h-7" />
          {buttonState.text}
        </button>
      </footer>
    </div>
  );
};

export default App;
