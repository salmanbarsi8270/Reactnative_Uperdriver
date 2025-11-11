// src/components/ShareLocation.tsx
import React from 'react';
import { View, Text, TouchableOpacity, Alert, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { generateTaxiGoLocationLink, generateGoogleMapsLink } from '../utils/locationSharing';

interface ShareLocationProps {
  latitude: number;
  longitude: number;
  address?: string;
}

const ShareLocation: React.FC<ShareLocationProps> = ({ latitude, longitude, address }) => {
  const shareLocation = async () => {
    try {
      const taxiGoLink = generateTaxiGoLocationLink(latitude, longitude, address);
      const googleMapsLink = generateGoogleMapsLink(latitude, longitude);
      
      const message = `Check out this location!\n\nTaxiGo App: ${taxiGoLink}\n\nGoogle Maps: ${googleMapsLink}`;
      
      const result = await Share.share({
        message,
        title: 'Share Location'
      });
      
      if (result.action === Share.sharedAction) {
        console.log('Location shared successfully');
      }
    } catch (error) {
      console.error('Error sharing location:', error);
      Alert.alert('Error', 'Failed to share location');
    }
  };

  const copyTaxiGoLink = async () => {
    const taxiGoLink = generateTaxiGoLocationLink(latitude, longitude, address);
    // You can use Clipboard from 'expo-clipboard' here
    Alert.alert('TaxiGo Link', `Copy this link:\n\n${taxiGoLink}`);
  };

  return (
    <View className="p-4 bg-gray-800 rounded-lg">
      <Text className="text-white text-lg font-bold mb-3">Share Location</Text>
      
      <TouchableOpacity 
        className="bg-blue-500 p-3 rounded-lg mb-2 flex-row items-center"
        onPress={shareLocation}
      >
        <Ionicons name="share-social" size={20} color="white" />
        <Text className="text-white ml-2 font-semibold">Share Location</Text>
      </TouchableOpacity>
      
      <TouchableOpacity 
        className="bg-green-500 p-3 rounded-lg flex-row items-center"
        onPress={copyTaxiGoLink}
      >
        <Ionicons name="link" size={20} color="white" />
        <Text className="text-white ml-2 font-semibold">Get TaxiGo Link</Text>
      </TouchableOpacity>
    </View>
  );
};

export default ShareLocation;