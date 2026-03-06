import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Calendar, 
  DollarSign, 
  Link as LinkIcon, 
  Bell, 
  Plus, 
  Facebook, 
  BookOpen, 
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  LogOut
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Meeting {
  id: number;
  title: string;
  date: string;
  description: string;
}

interface BudgetItem {
  Category: string;
  Budgeted: number;
  Spent: number;
  Remaining: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'meetings' | 'links'>('dashboard');
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [budget, setBudget] = useState<BudgetItem[]>([]);
  const [isGoogleAuth, setIsGoogleAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [newMeeting, setNewMeeting] = useState({ title: '', date: new Date(), description: '' });
  const [pushEnabled, setPushEnabled] = useState(false);

  useEffect(() => {
    fetchData();
    checkPushSubscription();
    
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        fetchData();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const meetingsRes = await fetch('/api/meetings');
      if (meetingsRes.ok) {
        const data = await meetingsRes.json();
        setMeetings(data);
      }

      const budgetRes = await fetch('/api/budget');
      if (budgetRes.ok) {
        const data = await budgetRes.json();
        setBudget(data.data);
        setIsGoogleAuth(true);
      } else if (budgetRes.status === 401) {
        setIsGoogleAuth(false);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const checkPushSubscription = async () => {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const registration = await navigator.serviceWorker.register('/sw.js');
      const subscription = await registration.pushManager.getSubscription();
      setPushEnabled(!!subscription);
    }
  };

  const subscribeToPush = async () => {
    try {
      const res = await fetch('/api/vapid-public-key');
      const { publicKey } = await res.json();

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey
      });

      await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription)
      });

      setPushEnabled(true);
    } catch (error) {
      console.error('Push subscription failed:', error);
    }
  };

  const handleGoogleLogin = async () => {
    const res = await fetch('/api/auth/google/url');
    const { url } = await res.json();
    window.open(url, 'google_auth', 'width=600,height=700');
  };

  const scheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newMeeting,
          date: newMeeting.date.toISOString()
        })
      });
      if (res.ok) {
        setShowScheduleModal(false);
        fetchData();
        setNewMeeting({ title: '', date: new Date(), description: '' });
      }
    } catch (error) {
      console.error('Error scheduling meeting:', error);
    }
  };

  const totalBudgeted = budget.reduce((acc, item) => acc + (Number(item.Budgeted) || 0), 0);
  const totalSpent = budget.reduce((acc, item) => acc + (Number(item.Spent) || 0), 0);
  const totalRemaining = totalBudgeted - totalSpent;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans">
      {/* Header */}
      <header className="bg-white border-b border-black/5 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center shadow-md border border-black/5">
              <img 
                src="/logo.png" 
                alt="Surya Gardens Logo" 
                className="w-full h-full object-contain bg-white" 
                referrerPolicy="no-referrer" 
              />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight">Surya Gardens</h1>
              <p className="text-[10px] uppercase tracking-widest text-black/40 font-semibold">Community Portal</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!pushEnabled && (
              <button 
                onClick={subscribeToPush}
                className="p-2 text-black/60 hover:text-emerald-600 transition-colors relative"
                title="Enable Notifications"
              >
                <Bell size={20} />
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
              </button>
            )}
            {!isGoogleAuth ? (
              <button 
                onClick={handleGoogleLogin}
                className="text-xs font-semibold bg-black text-white px-4 py-2 rounded-lg hover:bg-black/80 transition-all shadow-sm"
              >
                Connect Drive
              </button>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-100">
                <CheckCircle2 size={14} />
                <span className="text-xs font-medium">Drive Connected</span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 pb-24">
        {/* Navigation Tabs */}
        <div className="flex gap-1 bg-black/5 p-1 rounded-xl mb-8 w-fit">
          {[
            { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
            { id: 'meetings', icon: Calendar, label: 'Meetings' },
            { id: 'links', icon: LinkIcon, label: 'Resources' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === tab.id 
                  ? "bg-white text-black shadow-sm" 
                  : "text-black/50 hover:text-black/80"
              )}
            >
              <tab.icon size={18} />
              {tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-6 rounded-2xl border border-black/5 shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                      <DollarSign size={18} />
                    </div>
                    <span className="text-xs font-semibold text-black/40 uppercase tracking-wider">Total Budget</span>
                  </div>
                  <p className="text-3xl font-bold tracking-tight">₹{totalBudgeted.toLocaleString()}</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border border-black/5 shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-orange-50 text-orange-600 rounded-lg flex items-center justify-center">
                      <Clock size={18} />
                    </div>
                    <span className="text-xs font-semibold text-black/40 uppercase tracking-wider">Total Spent</span>
                  </div>
                  <p className="text-3xl font-bold tracking-tight">₹{totalSpent.toLocaleString()}</p>
                </div>
                <div className="bg-emerald-600 p-6 rounded-2xl shadow-lg shadow-emerald-600/20 text-white">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 bg-white/20 text-white rounded-lg flex items-center justify-center">
                      <CheckCircle2 size={18} />
                    </div>
                    <span className="text-xs font-semibold text-white/60 uppercase tracking-wider">Remaining</span>
                  </div>
                  <p className="text-3xl font-bold tracking-tight">₹{totalRemaining.toLocaleString()}</p>
                </div>
              </div>

              {/* Budget Table */}
              <div className="bg-white rounded-2xl border border-black/5 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-black/5 flex items-center justify-between">
                  <h3 className="font-bold">Budget Breakdown</h3>
                  {!isGoogleAuth && (
                    <div className="flex items-center gap-2 text-amber-600 bg-amber-50 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                      <AlertCircle size={12} />
                      Sync Required
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-black/[0.02] text-[10px] uppercase tracking-widest font-bold text-black/40">
                        <th className="px-6 py-4">Category</th>
                        <th className="px-6 py-4">Budgeted</th>
                        <th className="px-6 py-4">Spent</th>
                        <th className="px-6 py-4">Remaining</th>
                        <th className="px-6 py-4 text-right">Usage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/5">
                      {budget.length > 0 ? (
                        budget.map((item, i) => {
                          const usage = (item.Spent / item.Budgeted) * 100;
                          return (
                            <tr key={i} className="hover:bg-black/[0.01] transition-colors">
                              <td className="px-6 py-4 font-medium text-sm">{item.Category}</td>
                              <td className="px-6 py-4 text-sm">₹{Number(item.Budgeted).toLocaleString()}</td>
                              <td className="px-6 py-4 text-sm">₹{Number(item.Spent).toLocaleString()}</td>
                              <td className="px-6 py-4 text-sm font-semibold text-emerald-600">₹{Number(item.Remaining).toLocaleString()}</td>
                              <td className="px-6 py-4">
                                <div className="flex items-center justify-end gap-3">
                                  <div className="w-24 h-1.5 bg-black/5 rounded-full overflow-hidden">
                                    <div 
                                      className={cn(
                                        "h-full rounded-full transition-all duration-500",
                                        usage > 90 ? "bg-red-500" : usage > 70 ? "bg-orange-500" : "bg-emerald-500"
                                      )}
                                      style={{ width: `${Math.min(usage, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] font-bold text-black/40 w-8">{Math.round(usage)}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center gap-3 text-black/30">
                              <BookOpen size={48} strokeWidth={1} />
                              <p className="text-sm font-medium">
                                {isGoogleAuth 
                                  ? "No budget data found in the linked file." 
                                  : "Connect your Google Drive to load budget data."}
                              </p>
                              {!isGoogleAuth && (
                                <button 
                                  onClick={handleGoogleLogin}
                                  className="mt-2 text-xs font-bold text-emerald-600 hover:underline"
                                >
                                  Connect Now
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'meetings' && (
            <motion.div
              key="meetings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold tracking-tight">Association Meetings</h2>
                <button 
                  onClick={() => setShowScheduleModal(true)}
                  className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl font-semibold text-sm hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20"
                >
                  <Plus size={18} />
                  Schedule Meeting
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {meetings.length > 0 ? (
                  meetings.map((meeting) => (
                    <div key={meeting.id} className="bg-white p-6 rounded-2xl border border-black/5 shadow-sm flex items-start justify-between group">
                      <div className="flex gap-4">
                        <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex flex-col items-center justify-center border border-emerald-100">
                          <span className="text-[10px] font-bold uppercase leading-none mb-1">
                            {new Date(meeting.date).toLocaleString('default', { month: 'short' })}
                          </span>
                          <span className="text-lg font-bold leading-none">
                            {new Date(meeting.date).getDate()}
                          </span>
                        </div>
                        <div>
                          <h4 className="font-bold text-lg mb-1">{meeting.title}</h4>
                          <div className="flex items-center gap-3 text-black/40 text-xs mb-3">
                            <div className="flex items-center gap-1">
                              <Clock size={12} />
                              {new Date(meeting.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div className="flex items-center gap-1">
                              <Calendar size={12} />
                              {new Date(meeting.date).toLocaleDateString()}
                            </div>
                          </div>
                          <p className="text-sm text-black/60 leading-relaxed max-w-xl">
                            {meeting.description || "No description provided for this meeting."}
                          </p>
                        </div>
                      </div>
                      <button className="p-2 text-black/20 group-hover:text-black/60 transition-colors">
                        <ChevronRight size={20} />
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="bg-white py-20 rounded-2xl border border-dashed border-black/10 flex flex-col items-center gap-4 text-black/30">
                    <Calendar size={48} strokeWidth={1} />
                    <p className="text-sm font-medium">No meetings scheduled yet.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'links' && (
            <motion.div
              key="links"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-6"
            >
              <div className="bg-[#1877F2] p-8 rounded-3xl text-white relative overflow-hidden group cursor-pointer">
                <div className="relative z-10">
                  <Facebook size={40} className="mb-6" />
                  <h3 className="text-2xl font-bold mb-2">Facebook Community</h3>
                  <p className="text-white/80 text-sm mb-6 max-w-[240px]">Join our private group for daily updates and community discussions.</p>
                  <a 
                    href="https://facebook.com" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-white text-[#1877F2] px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/90 transition-all"
                  >
                    Visit Page
                    <ChevronRight size={16} />
                  </a>
                </div>
                <Facebook size={120} className="absolute -bottom-8 -right-8 text-white/10 group-hover:scale-110 transition-transform duration-500" />
              </div>

              <div className="bg-emerald-600 p-8 rounded-3xl text-white relative overflow-hidden group cursor-pointer">
                <div className="relative z-10">
                  <BookOpen size={40} className="mb-6" />
                  <h3 className="text-2xl font-bold mb-2">Community Magazine</h3>
                  <p className="text-white/80 text-sm mb-6 max-w-[240px]">Read our monthly digital magazine featuring stories and events.</p>
                  <a 
                    href="#" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-white text-emerald-600 px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/90 transition-all"
                  >
                    Read Latest
                    <ChevronRight size={16} />
                  </a>
                </div>
                <BookOpen size={120} className="absolute -bottom-8 -right-8 text-white/10 group-hover:scale-110 transition-transform duration-500" />
              </div>

              <div className="bg-white p-6 rounded-2xl border border-black/5 shadow-sm md:col-span-2">
                <h4 className="font-bold mb-4">Quick Links</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Emergency Contacts', icon: AlertCircle },
                    { label: 'Maintenance Request', icon: Plus },
                    { label: 'Facility Booking', icon: Calendar },
                    { label: 'Resident Directory', icon: BookOpen },
                  ].map((link, i) => (
                    <button key={i} className="flex flex-col items-center gap-3 p-4 rounded-xl hover:bg-black/[0.02] transition-all border border-transparent hover:border-black/5">
                      <div className="w-10 h-10 bg-black/5 rounded-lg flex items-center justify-center text-black/60">
                        <link.icon size={20} />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-black/60 text-center">{link.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Schedule Modal */}
      <AnimatePresence>
        {showScheduleModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowScheduleModal(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl relative z-10 overflow-hidden"
            >
              <div className="p-6 border-b border-black/5 bg-black/[0.02]">
                <h3 className="text-xl font-bold">Schedule Meeting</h3>
                <p className="text-xs text-black/40 font-medium mt-1">Residents will be notified via push notification.</p>
              </div>
              <form onSubmit={scheduleMeeting} className="p-6 space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 ml-1">Meeting Title</label>
                  <input 
                    required
                    type="text" 
                    value={newMeeting.title}
                    onChange={e => setNewMeeting({...newMeeting, title: e.target.value})}
                    placeholder="e.g. Monthly General Body Meeting"
                    className="w-full bg-black/5 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 transition-all outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 ml-1">Date & Time</label>
                  <div className="w-full">
                    <DatePicker
                      selected={newMeeting.date}
                      onChange={(date: Date) => setNewMeeting({...newMeeting, date})}
                      showTimeSelect
                      dateFormat="Pp"
                      className="w-full bg-black/5 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 transition-all outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-black/40 ml-1">Description (Optional)</label>
                  <textarea 
                    value={newMeeting.description}
                    onChange={e => setNewMeeting({...newMeeting, description: e.target.value})}
                    placeholder="Agenda points, location, etc."
                    rows={3}
                    className="w-full bg-black/5 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-emerald-500 transition-all outline-none resize-none"
                  />
                </div>
                <div className="flex gap-3 pt-4">
                  <button 
                    type="button"
                    onClick={() => setShowScheduleModal(false)}
                    className="flex-1 px-4 py-3 rounded-xl font-bold text-sm text-black/40 hover:bg-black/5 transition-all"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 bg-emerald-600 text-white px-4 py-3 rounded-xl font-bold text-sm hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20"
                  >
                    Schedule & Notify
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Nav (Visual only for now) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-black/5 px-6 py-3 flex justify-between items-center z-40">
        <button onClick={() => setActiveTab('dashboard')} className={cn("p-2 rounded-lg", activeTab === 'dashboard' ? "text-emerald-600 bg-emerald-50" : "text-black/40")}>
          <LayoutDashboard size={24} />
        </button>
        <button onClick={() => setActiveTab('meetings')} className={cn("p-2 rounded-lg", activeTab === 'meetings' ? "text-emerald-600 bg-emerald-50" : "text-black/40")}>
          <Calendar size={24} />
        </button>
        <button onClick={() => setActiveTab('links')} className={cn("p-2 rounded-lg", activeTab === 'links' ? "text-emerald-600 bg-emerald-50" : "text-black/40")}>
          <LinkIcon size={24} />
        </button>
      </nav>
    </div>
  );
}
