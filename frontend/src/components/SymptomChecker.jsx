import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CalendarCheck,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import api from '../services/api';

const departmentImageModules = import.meta.glob('../assets/department/*', {
  eager: true,
  import: 'default',
});

const DEPARTMENT_IMAGES = Object.entries(departmentImageModules).reduce((acc, [path, src]) => {
  const fileName = path.split('/').pop()?.toLowerCase() || '';
  const baseKey = fileName.split('.')[0];
  if (baseKey) acc[baseKey] = src;
  return acc;
}, {});

const AGE_GROUPS = [
  { label: 'Child', value: 'Child (<12)' },
  { label: 'Adult', value: 'Adult (18-59)' },
  { label: 'Senior', value: 'Senior (60+)' },
];

const GENDERS = ['Male', 'Female'];

function getDepartmentImageByCode(code = '') {
  const normalized = String(code).trim().toUpperCase();
  const codeMap = {
    CARD: DEPARTMENT_IMAGES.cardiology,
    DERM: DEPARTMENT_IMAGES.dermatology,
    SURG: DEPARTMENT_IMAGES['general-surgery'],
    NEURO: DEPARTMENT_IMAGES.neurology,
    ORTHO: DEPARTMENT_IMAGES.orthopedics,
    OPD: DEPARTMENT_IMAGES.opd,
    PED: DEPARTMENT_IMAGES.pediatrics,
  };
  return codeMap[normalized] || DEPARTMENT_IMAGES.opd || null;
}

function getUrgencyBadgeClass(urgency = 'Normal') {
  const level = String(urgency).toLowerCase();
  if (level === 'emergency') return 'bg-rose-100 text-rose-700 border-rose-200';
  if (level === 'urgent') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-teal-100 text-teal-800 border-teal-200';
}

export default function SymptomChecker() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [quickReplies, setQuickReplies] = useState([]);
  const [ageGroup, setAgeGroup] = useState('Adult (18-59)');
  const [gender, setGender] = useState('Male');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [voiceLang, setVoiceLang] = useState('si-LK');
  const [isListening, setIsListening] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const recognitionRef = useRef(null);
  const fileInputRef = useRef(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  const toggleListening = () => {
    if (!speechSupported) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = voiceLang;
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseText = input.trim();
    setError('');

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      const cleaned = transcript.trim();
      setInput(baseText ? `${baseText} ${cleaned}` : cleaned);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone permission denied. Please allow mic access.');
      } else if (event.error === 'no-speech') {
        setError('No speech detected. Please try again.');
      } else {
        setError('Voice input failed. Please type your symptoms.');
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setError('Could not start microphone. Please try again.');
      setIsListening(false);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setError('Please select a JPEG, PNG, or WebP image.');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      setError('Image size must be 4MB or less.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const MAX_DIM = 800;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setError('Could not process the selected image.');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
        const base64 = compressedDataUrl.split(',')[1] || '';
        if (!base64) {
          setError('Could not compress the selected image.');
          return;
        }

        setError('');
        setSelectedImage({
          base64,
          mimeType: 'image/jpeg',
          previewUrl: compressedDataUrl,
        });
      };
      img.onerror = () => {
        setError('Could not load the selected image.');
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setError('Failed to read the selected image.');
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if ((!trimmed && !selectedImage) || loading) return;

    const messageText = trimmed || 'Please analyze this uploaded image.';
    const imageToSend = selectedImage
      ? { base64: selectedImage.base64, mimeType: selectedImage.mimeType }
      : undefined;

    const updatedMessages = [
      ...messages,
      {
        role: 'user',
        content: messageText,
        imagePreview: selectedImage?.previewUrl,
      },
    ];
    setMessages(updatedMessages);
    setInput('');
    setSelectedImage(null);
    setQuickReplies([]);
    setError('');
    setLoading(true);

    try {
      const payloadMessages = updatedMessages.map(({ role, content }) => ({ role, content }));
      const { data } = await api.post('/ai/recommend-doctor', {
        messages: payloadMessages,
        patientInfo: { ageGroup, gender },
        ...(imageToSend ? { image: imageToSend } : {}),
      });

      if (data.status === 'ASK_FOLLOWUP' && data.followUpQuestion) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: data.followUpQuestion },
        ]);
        setQuickReplies(Array.isArray(data.quickReplies) ? data.quickReplies : []);
      } else if (data.status === 'FINAL_RECOMMENDATION' && data.analysis) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: data.analysis.reason,
            recommendation: data,
          },
        ]);
      } else {
        setError('Unexpected response from AI assistant. Please try again.');
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to analyze symptoms right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleBookDoctor = (doc, reason) => {
    setIsOpen(false);
    navigate(user ? '/appointments' : '/login', {
      state: {
        selectedDoctor: doc,
        triageSummary: reason,
      },
    });
  };

  const handleReset = () => {
    setMessages([]);
    setQuickReplies([]);
    setInput('');
    setSelectedImage(null);
    setError('');
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Pop-up Chat Window */}
      {isOpen && (
        <div className="mb-3 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl sm:w-[400px]">
          {/* Header */}
          <div className="flex items-center justify-between bg-teal-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold leading-tight">AI Symptom Assistant</h3>
                <p className="text-[11px] text-teal-100">ApexHealth Smart Triage</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  aria-label="Start new check"
                  title="Start New Check"
                  onClick={handleReset}
                  className="rounded-lg p-1.5 text-teal-100 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close AI Symptom Assistant"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-teal-100 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Compact Patient Context Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2">
            <div className="flex items-center gap-1">
              {AGE_GROUPS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setAgeGroup(item.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    ageGroup === item.value
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              {GENDERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    gender === g
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Thread */}
          <div className="max-h-[380px] min-h-[240px] space-y-3 overflow-y-auto p-3.5">
            {/* Initial Greeting */}
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 shadow-xs">
                Hi! Describe your symptoms in English, Sinhala, or Singlish (e.g.,{' '}
                <span className="font-semibold text-slate-900">&ldquo;oluwa ridenw&rdquo;</span> or{' '}
                <span className="font-semibold text-slate-900">&ldquo;chest tightness&rdquo;</span>
                ) and I&apos;ll guide you to the right specialist.
              </div>
            </div>

            {/* Conversation Messages */}
            {messages.map((msg, idx) => {
              if (msg.recommendation?.analysis) {
                const rec = msg.recommendation;
                const recImage = getDepartmentImageByCode(rec.analysis.departmentCode);
                return (
                  <div
                    key={`rec-${idx}`}
                    className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      {recImage && (
                        <img
                          src={recImage}
                          alt={rec.analysis.departmentName || 'Recommended department'}
                          className="h-14 w-14 shrink-0 rounded-xl object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {rec.analysis.departmentName || rec.analysis.departmentCode}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getUrgencyBadgeClass(
                              rec.analysis.urgency,
                            )}`}
                          >
                            {rec.analysis.urgency || 'Normal'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {rec.analysis.reason}
                        </p>
                      </div>
                    </div>

                    {rec.analysis.preparationTip && (
                      <div className="rounded-xl bg-teal-50/80 px-3 py-2 text-xs text-teal-900">
                        <span className="font-semibold">Tip:</span> {rec.analysis.preparationTip}
                      </div>
                    )}

                    {Array.isArray(rec.doctors) && rec.doctors.length > 0 ? (
                      <div className="space-y-2 border-t border-slate-100 pt-2.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Available Specialists
                        </p>
                        <div className="space-y-2">
                          {rec.doctors.slice(0, 3).map((doc) => {
                            const docName = doc.user?.name || doc.name || 'Specialist Doctor';
                            const feeText = doc.consultationFee
                              ? `Rs. ${Number(doc.consultationFee).toLocaleString('en-LK')}`
                              : null;
                            const slotText = doc.slotDuration ? `${doc.slotDuration} min` : null;
                            const meta = [feeText, slotText].filter(Boolean).join(' · ');

                            return (
                              <div
                                key={doc._id || doc.id || docName}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <Stethoscope className="h-4 w-4 shrink-0 text-teal-700" />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-slate-900">
                                      {docName}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-500">
                                      {meta ||
                                        doc.specialization ||
                                        rec.analysis.departmentName}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleBookDoctor(doc, rec.analysis.reason)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600"
                                >
                                  <CalendarCheck className="h-3 w-3" />
                                  Book
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleBookDoctor(null, rec.analysis.reason)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-600"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        Book Appointment
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Start New Check
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={`${msg.role}-${idx}`}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                      msg.role === 'user'
                        ? 'rounded-tr-sm bg-teal-700 text-white'
                        : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Uploaded symptom"
                        className="mb-2 max-h-36 w-full rounded-lg object-cover"
                      />
                    )}
                    {msg.content}
                  </div>
                </div>
              );
            })}

            {/* Quick Reply Chips */}
            {!loading && quickReplies.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quickReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => sendMessage(reply)}
                    className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-teal-800 transition-colors hover:bg-teal-100"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            {/* Loading Indicator */}
            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 shadow-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                  Analyzing symptoms...
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar (Always Active) */}
          <div className="border-t border-slate-200 bg-white p-3">
              {selectedImage && (
                <div className="mb-2 flex items-center gap-2">
                  <div className="relative inline-block">
                    <img
                      src={selectedImage.previewUrl}
                      alt="Selected preview"
                      className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      aria-label="Remove selected image"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-white shadow hover:bg-slate-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Image ready to send
                  </span>
                </div>
              )}
              {isListening && (
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-rose-600">
                  <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                  {voiceLang === 'si-LK'
                    ? 'සවන් දෙමින් පවතී...'
                    : 'Listening... Speak now'}
                </p>
              )}
              <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                  aria-label="Upload symptom or prescription image"
                  title="Upload photo (max 4MB)"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                {speechSupported && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setVoiceLang((prev) => (prev === 'si-LK' ? 'en-US' : 'si-LK'))
                      }
                      disabled={isListening || loading}
                      title="Switch voice language (Sinhala / English)"
                      className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
                    >
                      {voiceLang === 'si-LK' ? 'සිං' : 'EN'}
                    </button>
                    <button
                      type="button"
                      onClick={toggleListening}
                      disabled={loading}
                      aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                      title={isListening ? 'Stop listening' : 'Speak symptoms'}
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-50 ${
                        isListening
                          ? 'animate-pulse bg-rose-500 text-white hover:bg-rose-600'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>
                  </>
                )}
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type or speak symptoms..."
                  disabled={loading}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={loading || (!input.trim() && !selectedImage)}
                  aria-label="Send message"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Toggle AI Symptom Assistant"
        className="group flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3.5 text-white shadow-xl transition-all duration-200 hover:bg-teal-800 hover:shadow-2xl"
      >
        <Sparkles className="h-5 w-5 shrink-0" />
        <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-all duration-200 group-hover:max-w-[180px] group-hover:pr-1">
          AI Symptom Assistant
        </span>
      </button>
    </div>
  );
}
