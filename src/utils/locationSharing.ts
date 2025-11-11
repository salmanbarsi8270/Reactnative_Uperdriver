// src/utils/locationSharing.ts

import { Linking } from "react-native";

/**
 * Generate a TaxiGo deep link for sharing locations
 */
export const generateTaxiGoLocationLink = (latitude: number, longitude: number, address?: string): string => {
  // Using our custom domain (you need to register this domain)
  const baseUrl = 'https://taxigo.app/location';
  
  const params = new URLSearchParams({
    lat: latitude.toString(),
    lng: longitude.toString(),
    app: 'taxigo'
  });
  
  if (address) {
    params.append('address', encodeURIComponent(address));
  }
  
  return `${baseUrl}?${params.toString()}`;
};

/**
 * Generate a Google Maps link (for sharing with others who might not have the app)
 */
export const generateGoogleMapsLink = (latitude: number, longitude: number): string => {
  return `https://www.google.com/maps?q=${latitude},${longitude}&app=taxigo`;
};

/**
 * Parse coordinates from any supported URL format
 */
export const parseLocationFromUrl = (url: string): { latitude: number; longitude: number; address?: string } | null => {
  try {
    const urlObj = new URL(url);
    
    // Handle taxigo.app links
    if (urlObj.hostname.includes('taxigo.app')) {
      const lat = urlObj.searchParams.get('lat');
      const lng = urlObj.searchParams.get('lng');
      const address = urlObj.searchParams.get('address');
      
      if (lat && lng) {
        return {
          latitude: parseFloat(lat),
          longitude: parseFloat(lng),
          address: address ? decodeURIComponent(address) : undefined
        };
      }
    }
    
    // Handle Google Maps links
    if (urlObj.hostname.includes('google.com') || urlObj.hostname.includes('maps.google.com')) {
      return parseGoogleMapsUrl(url);
    }
    
    return null;
  } catch (error) {
    console.error('Error parsing location URL:', error);
    return null;
  }
};

/**
 * Parse coordinates from Google Maps URL
 */
const parseGoogleMapsUrl = (url: string): { latitude: number; longitude: number } | null => {
  try {
    // Format 1: https://www.google.com/maps/place/9°43'38.5"N+77°16'39.7"E/
    const placeMatch = url.match(/maps\/place\/([^/]+)/);
    if (placeMatch) {
      const coordinatesStr = placeMatch[1];
      const coordMatch = coordinatesStr.match(/(\d+)°(\d+)'([\d.]+)"([NS])\+(\d+)°(\d+)'([\d.]+)"([EW])/);
      
      if (coordMatch) {
        const [_, latDeg, latMin, latSec, latDir, lngDeg, lngMin, lngSec, lngDir] = coordMatch;
        
        const lat = convertDMSToDD(parseFloat(latDeg), parseFloat(latMin), parseFloat(latSec), latDir);
        const lng = convertDMSToDD(parseFloat(lngDeg), parseFloat(lngMin), parseFloat(lngSec), lngDir);
        
        return { latitude: lat, longitude: lng };
      }
    }
    
    // Format 2: @lat,lng
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      return {
        latitude: parseFloat(atMatch[1]),
        longitude: parseFloat(atMatch[2])
      };
    }
    
    // Format 3: ?q=lat,lng
    const qMatch = url.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (qMatch) {
      return {
        latitude: parseFloat(qMatch[1]),
        longitude: parseFloat(qMatch[2])
      };
    }
    
    return null;
  } catch (error) {
    console.error('Error parsing Google Maps URL:', error);
    return null;
  }
};

/**
 * Convert DMS to Decimal Degrees
 */
const convertDMSToDD = (degrees: number, minutes: number, seconds: number, direction: string): number => {
  let dd = degrees + minutes / 60 + seconds / 3600;
  if (direction === 'S' || direction === 'W') {
    dd = dd * -1;
  }
  return dd;
};

/**
 * Check if a URL can be handled by the app
 */
export const canHandleUrl = async (url: string): Promise<boolean> => {
  try {
    return await Linking.canOpenURL(url);
  } catch (error) {
    return false;
  }
};