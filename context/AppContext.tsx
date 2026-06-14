
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { UserRole, CropListing, Offer, DealStatus, User, ChatMessage, Notification } from '../types';
import { authService } from '../services/authService';
import { dataService } from '../services/dataService';

interface AppContextType {
  user: User | null;
  signup: (name: string, phone: string, password: string, role: UserRole) => Promise<void>;
  login: (phone: string, password: string) => Promise<void>;
  logout: () => void;
  startVerification: (cnic: string) => Promise<void>;
  verifyIdentity: (cnic: string) => Promise<void>;
  updateUserProfile: (name: string, avatar?: string, cnic?: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  setUserRole: (role: UserRole) => void; 
  
  listings: CropListing[];
  addListing: (listing: CropListing) => void;
  addOffer: (listingId: string, offer: Offer) => void;
  acceptOffer: (listingId: string, offerId: string) => void;
  declineOffer: (listingId: string, offerId: string) => void;
  completeDeal: (listingId: string) => void;
  
  getDealMessages: (listingId: string) => ChatMessage[];
  sendDealMessage: (listingId: string, text: string) => void;
  
  notifications: Notification[];
  markNotificationsAsRead: () => void;
  refreshListings: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [listings, setListings] = useState<CropListing[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [tempRole, setTempRole] = useState<UserRole>(UserRole.FARMER);

  // Load User Session
  useEffect(() => {
    const sessionUser = authService.getSession();
    if (sessionUser) {
      setUser(sessionUser);
    }
  }, []);

  // Load Listings from Storage
  useEffect(() => {
    // We now rely on WebSocket INIT for initial listings
    // But we can fetch them via API too for faster initial render
    fetch('/api/listings')
      .then(res => res.json())
      .then(data => setListings(data))
      .catch(err => console.error("Failed to fetch listings", err));
  }, []);

  // Load Notifications
  useEffect(() => {
    if (user) {
      const notes = dataService.getNotifications(user.id);
      setNotifications(notes);
      
      const interval = setInterval(() => {
        const updatedNotes = dataService.getNotifications(user.id);
        setNotifications(updatedNotes);
      }, 3000); // Polling for notifications
      
      return () => clearInterval(interval);
    }
  }, [user]);

  const signup = async (name: string, phone: string, password: string, role: UserRole) => {
    await new Promise(resolve => setTimeout(resolve, 800)); 
    const newUser = authService.signup(name, phone, password, role);
    setUser(newUser);
    authService.setSession(newUser);
  };

  const login = async (phone: string, password: string) => {
    await new Promise(resolve => setTimeout(resolve, 800));
    const loggedUser = authService.login(phone, password);
    setUser(loggedUser);
    authService.setSession(loggedUser);
  };

  const logout = () => {
    setUser(null);
    authService.clearSession();
  };

  const startVerification = async (cnic: string) => {
    if (!user) return;
    const updatedUser = authService.updateUser(user.id, { 
      cnic, 
      verificationStatus: 'PENDING' 
    });
    setUser(updatedUser);
  };

  const verifyIdentity = async (cnic: string) => {
    if (!user) return;
    await new Promise(resolve => setTimeout(resolve, 1000));
    const updatedUser = authService.updateVerification(user.id, cnic);
    setUser(updatedUser);
  };

  const updateUserProfile = async (name: string, avatar?: string, cnic?: string) => {
    if (!user) return;
    await new Promise(resolve => setTimeout(resolve, 500));
    const updates: any = { name };
    if (avatar) updates.avatar = avatar;
    if (cnic) updates.cnic = cnic;
    
    const updatedUser = authService.updateUser(user.id, updates);
    setUser(updatedUser);
  };

  const deleteAccount = async () => {
    if (!user) return;
    await new Promise(resolve => setTimeout(resolve, 1000));
    authService.deleteUser(user.id);
    setUser(null);
  };

  const setUserRole = (role: UserRole) => {
    setTempRole(role);
  };

  // WebSocket for Real-Time
  useEffect(() => {
    let socket: WebSocket | null = null;
    let isMounted = true;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}`;
      socket = new WebSocket(wsUrl);

      socket.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const data = JSON.parse(event.data);
          switch (data.type) {
            case 'INIT':
              setListings(data.payload.listings);
              break;
            case 'NEW_LISTING':
              setListings(prev => {
                if (prev.find(l => l.id === data.payload.id)) return prev;
                return [data.payload, ...prev];
              });
              break;
            case 'NEW_OFFER':
              setListings(prev => prev.map(l => 
                l.id === data.payload.listingId 
                  ? { ...l, offers: [...l.offers, data.payload.offer] }
                  : l
              ));
              break;
            case 'OFFER_ACCEPTED':
              setListings(prev => prev.map(l => 
                l.id === data.payload.listingId 
                  ? { ...l, status: DealStatus.ACCEPTED, acceptedOfferId: data.payload.offerId }
                  : l
              ));
              break;
            case 'OFFER_DECLINED':
              setListings(prev => prev.map(l => 
                l.id === data.payload.listingId 
                  ? { ...l, offers: l.offers.filter(o => o.id !== data.payload.offerId) }
                  : l
              ));
              break;
            case 'DEAL_COMPLETED':
              setListings(prev => prev.map(l => 
                l.id === data.payload.listingId 
                  ? { ...l, status: DealStatus.COMPLETED }
                  : l
              ));
              break;
            case 'NEW_MESSAGE':
              if (data.payload.message) {
                 dataService.saveMessage(data.payload.listingId, data.payload.message);
              }
              break;
          }
        } catch (err) {
          console.error("Failed to parse WS message", err);
        }
      };

      socket.onerror = (error) => {
        console.warn("WebSocket error observed:", error);
      };

      socket.onclose = () => {
        if (isMounted) {
          console.log("WebSocket closed, retrying in 3s...");
          setTimeout(() => {
            if (isMounted) connect();
          }, 3000);
        }
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (socket) {
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close();
        }
      }
    };
  }, []);

  const addListing = async (listing: CropListing) => {
    // Optimistically add to state first to guarantee instant live feed representation
    setListings(prev => {
      if (prev.some(l => l.id === listing.id)) return prev;
      return [listing, ...prev];
    });

    try {
      await fetch('/api/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(listing)
      });
    } catch (err) {
      console.error("Error saving listing to server:", err);
    }
  };

  const addOffer = async (listingId: string, offer: Offer) => {
    // Optimistically update offers list inside specific listing instantly
    setListings(prev => prev.map(l => 
      l.id === listingId 
        ? { ...l, offers: l.offers.some(o => o.id === offer.id) ? l.offers : [...l.offers, offer] }
        : l
    ));

    try {
      await fetch('/api/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, offer })
      });
    } catch (err) {
      console.error("Error posting offer:", err);
    }
  };

  const acceptOffer = async (listingId: string, offerId: string) => {
    setListings(prev => prev.map(l => 
      l.id === listingId 
        ? { ...l, status: DealStatus.ACCEPTED, acceptedOfferId: offerId }
        : l
    ));

    try {
      await fetch('/api/offers/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, offerId })
      });
    } catch (err) {
      console.error("Error accepting offer:", err);
    }
  };

  const declineOffer = async (listingId: string, offerId: string) => {
    setListings(prev => prev.map(l => 
      l.id === listingId 
        ? { ...l, offers: l.offers.filter(o => o.id !== offerId) }
        : l
    ));

    try {
      await fetch('/api/offers/decline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, offerId })
      });
    } catch (err) {
      console.error("Error declining offer:", err);
    }
  };

  const completeDeal = async (listingId: string) => {
    setListings(prev => prev.map(l => 
      l.id === listingId 
        ? { ...l, status: DealStatus.COMPLETED }
        : l
    ));

    try {
      await fetch('/api/listings/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId })
      });
    } catch (err) {
      console.error("Error completing deal:", err);
    }
  };

  const getDealMessages = (listingId: string) => {
    // We still use dataService as a cache that gets updated by WebSocket
    // but we can also fetch from API
    return dataService.getMessages(listingId);
  };

  const sendDealMessage = async (listingId: string, text: string) => {
    if (!user) return;
    const msg: ChatMessage = {
      id: Date.now().toString(),
      sender: user.name,
      text: text,
      timestamp: Date.now()
    };
    
    // Optimistically save message to dataService cache instantly
    dataService.saveMessage(listingId, msg);

    try {
      await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId, message: msg })
      });
    } catch (err) {
      console.error("Error sending deal message:", err);
    }
  };


  const markNotificationsAsRead = () => {
    if (user) {
      dataService.markNotificationsRead(user.id);
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
    }
  };

  const refreshListings = async () => {
    try {
      const res = await fetch('/api/listings');
      if (res.ok) {
        const data = await res.json();
        setListings(data);
      }
    } catch (err) {
      console.error("Failed to refresh listings:", err);
    }
  };

  return (
    <AppContext.Provider value={{
      user,
      signup,
      login,
      logout,
      startVerification,
      verifyIdentity,
      updateUserProfile,
      deleteAccount,
      setUserRole,
      listings,
      addListing,
      addOffer,
      acceptOffer,
      declineOffer,
      completeDeal,
      getDealMessages,
      sendDealMessage,
      notifications,
      markNotificationsAsRead,
      refreshListings
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};
