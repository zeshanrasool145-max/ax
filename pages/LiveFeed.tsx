
import React, { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { MapPin, Package, Clock, ArrowRight, TrendingUp } from 'lucide-react';
import { UserRole } from '../types';

export const LiveFeed: React.FC = () => {
  const { listings, user, refreshListings } = useAppContext();
  const navigate = useNavigate();

  // Pull to refresh states
  const [pullStart, setPullStart] = useState<number | null>(null);
  const [pullDistance, setPullDistance] = useState<number>(0);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const threshold = 70;

  // Show only OPEN or NEGOTIATING deals in the live feed
  const liveListings = listings
    .filter(l => l.status === 'OPEN' || l.status === 'NEGOTIATING')
    .sort((a, b) => b.createdAt - a.createdAt);

  const getTimeAgo = (timestamp: number) => {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  const handleStart = (clientY: number, scrollTop: number) => {
    if (scrollTop === 0 && !refreshing) {
      setPullStart(clientY);
    }
  };

  const handleMove = (clientY: number) => {
    if (pullStart === null) return;
    const dy = clientY - pullStart;
    if (dy > 0) {
      // Resistance calculation to feel organic
      const distance = Math.min(100, dy * 0.45);
      setPullDistance(distance);
    } else {
      setPullDistance(0);
    }
  };

  const handleEnd = async () => {
    if (pullStart === null) return;
    setPullStart(null);
    if (pullDistance >= threshold) {
      setRefreshing(true);
      setPullDistance(56); // Keep a tidy height during spinner phase
      try {
        await refreshListings();
      } catch (err) {
        console.error("Refresh failed:", err);
      } finally {
        setTimeout(() => {
          setRefreshing(false);
          setPullDistance(0);
        }, 600);
      }
    } else {
      setPullDistance(0);
    }
  };

  // Touch handlers
  const onTouchStart = (e: React.TouchEvent) => {
    const mainEl = e.currentTarget.closest('main');
    const scrollTop = mainEl ? mainEl.scrollTop : 0;
    handleStart(e.touches[0].clientY, scrollTop);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (pullStart !== null) {
      handleMove(e.touches[0].clientY);
      // Prevent overshoot default pull-to-refresh of mobile browsers
      if (pullDistance > 5 && e.cancelable) {
        e.preventDefault();
      }
    }
  };

  const onTouchEnd = () => {
    handleEnd();
  };

  // Mouse drag handlers for rich desktop support
  const onMouseDown = (e: React.MouseEvent) => {
    const mainEl = e.currentTarget.closest('main');
    const scrollTop = mainEl ? mainEl.scrollTop : 0;
    handleStart(e.clientY, scrollTop);
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (pullStart !== null) {
      handleMove(e.clientY);
    }
  };

  const onMouseUp = () => {
    handleEnd();
  };

  return (
    <div 
      className="space-y-3 p-3 pb-24 max-w-md mx-auto relative select-none"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      <div className="flex justify-between items-center mb-1 px-1">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center">
            <span className="w-2.5 h-2.5 bg-red-500 rounded-full mr-2 animate-pulse"></span>
            Live Posts
          </h1>
          <p className="text-xs text-gray-500">Real-time listing feed</p>
        </div>
      </div>

      {/* Elegant Pull to Refresh Indicator Overlay / Header */}
      <div 
        style={{ 
          height: `${pullDistance}px`,
          opacity: pullDistance > 0 ? Math.min(1, pullDistance / 20) : 0,
          transition: pullStart === null ? 'all 0.3s cubic-bezier(0.25, 1, 0.5, 1)' : 'none'
        }}
        className="overflow-hidden flex flex-col items-center justify-center bg-agri-50 text-agri-700 rounded-xl border border-agri-100/60 w-full mb-1"
      >
        <div className="flex items-center justify-center gap-2 py-2">
          {refreshing ? (
            <svg className="animate-spin h-5 w-5 text-agri-600" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          ) : (
            <svg 
              style={{ transform: `rotate(${pullDistance * 4}deg)` }}
              className="w-5 h-5 text-agri-600 transition-transform duration-75" 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 12a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7V5m0 0L8 9m4-4l4 4" />
            </svg>
          )}
          <span className="text-xs font-semibold tracking-wide text-agri-800">
            {refreshing 
              ? 'Updating lists...' 
              : pullDistance >= threshold 
                ? 'Release to update feed' 
                : 'Pull down to update'}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {liveListings.map(listing => (
          <div 
            key={listing.id}
            onClick={() => navigate(`/deal/${listing.id}`)}
            className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden cursor-pointer active:scale-[0.98] transition touch-manipulation"
          >
            {/* Header with User Info */}
            <div className="p-3 pb-2 flex justify-between items-start">
               <div className="flex items-center gap-2">
                 <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center font-bold text-agri-700 text-xs text-center leading-8">
                   {listing.farmerName.charAt(0)}
                 </div>
                 <div>
                   <h3 className="font-bold text-gray-900 text-sm leading-tight">{listing.farmerName}</h3>
                   <div className="flex items-center text-[10px] text-gray-500 mt-0.5">
                     <Clock className="w-2.5 h-2.5 mr-1" />
                     {getTimeAgo(listing.createdAt)}
                     <span className="mx-1">•</span>
                     <MapPin className="w-2.5 h-2.5 mr-1" />
                     {listing.location.split(',')[0]}
                   </div>
                 </div>
               </div>
               <div className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">
                 Live
               </div>
            </div>

            {/* Content */}
            <div className="px-3 py-1">
               <div className="flex gap-3">
                  <img src={listing.imageUrl} alt={listing.cropType} className="w-16 h-16 rounded-lg object-cover flex-shrink-0 bg-gray-100 border border-gray-50" />
                  <div className="flex-grow min-w-0">
                     <h4 className="text-base font-bold text-gray-800 truncate">{listing.cropType}</h4>
                     <p className="text-xs text-gray-600 line-clamp-2 mb-1 leading-relaxed">{listing.description}</p>
                     <div className="flex items-center gap-2 text-[10px] font-medium">
                        <span className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-700 flex items-center whitespace-nowrap">
                          <Package className="w-2.5 h-2.5 mr-1" />
                          {listing.quantity} kg
                        </span>
                        <span className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-700 whitespace-nowrap">
                          Gr. {listing.quality}
                        </span>
                     </div>
                  </div>
               </div>
            </div>

            {/* Action Footer */}
            <div className="px-3 py-2 bg-gray-50 border-t border-gray-100 flex justify-between items-center mt-2">
               <div className="text-xs">
                 <span className="text-gray-500">Ask:</span>
                 <span className="font-bold text-gray-900 ml-1">{listing.basePrice}</span>
               </div>
               
               {user?.role === UserRole.BROKER ? (
                 <button className="bg-agri-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm flex items-center active:bg-agri-700">
                   Rate <ArrowRight className="w-3 h-3 ml-1" />
                 </button>
               ) : (
                 <div className="flex items-center text-[10px] text-blue-600 font-medium">
                   <TrendingUp className="w-3 h-3 mr-1" />
                   {listing.offers.length} Offers
                 </div>
               )}
            </div>
          </div>
        ))}

        {liveListings.length === 0 && (
           <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-300">
              <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <p className="text-gray-500 text-sm">No live posts.</p>
           </div>
        )}
      </div>
    </div>
  );
};

