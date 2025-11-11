// src/components/DeepLinkTester.tsx
import React from 'react';
import { View, Text, TouchableOpacity, Alert, Linking } from 'react-native';

const DeepLinkTester = () => {
  const testDeepLinks = [
    {
      name: 'Open Ride Screen',
      url: 'taxigo://ride/12345',
    },
    {
      name: 'Open Profile',
      url: 'taxigo://profile',
    },
    {
      name: 'Open Login',
      url: 'taxigo://login',
    },
    {
      name: 'Open Home',
      url: 'taxigo://home',
    },
  ];

  const handleTestLink = async (url: string) => {
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', `Cannot open URL: ${url}`);
      }
    } catch (error) {
      Alert.alert('Error', `Failed to open URL: ${error}`);
    }
  };

  return (
    <View className="p-4">
      <Text className="text-white text-lg font-bold mb-4">Test Deep Links:</Text>
      {testDeepLinks.map((link, index) => (
        <TouchableOpacity
          key={index}
          className="bg-blue-500 p-3 rounded-lg mb-2"
          onPress={() => handleTestLink(link.url)}
        >
          <Text className="text-white text-center font-semibold">
            {link.name}
          </Text>
          <Text className="text-white text-xs text-center mt-1">
            {link.url}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

export default DeepLinkTester;