// components/Payment.tsx — DARK THEME FIXED
import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, TextInput,} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type PaymentMethod = 'card' | 'upi' | 'cash' | 'wallet';

const Payment = ({ rideData, onPaymentSuccess, onClose }: any) => {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('upi');
  const [isProcessing, setIsProcessing] = useState(false);

  const paymentMethods = [
    {
      id: 'upi' as PaymentMethod,
      name: 'UPI',
      icon: '📱',
      description: 'Pay using UPI apps',
      popular: true,
    },
    {
      id: 'cash' as PaymentMethod,
      name: 'Cash',
      icon: '💵',
      description: 'Pay with cash',
      popular: false,
    },
    {
      id: 'card' as PaymentMethod,
      name: 'Credit/Debit Card',
      icon: '💳',
      description: 'Pay with your card',
      popular: false,
    },
    {
      id: 'wallet' as PaymentMethod,
      name: 'Ride Wallet',
      icon: '💰',
      description: 'Use wallet balance',
      popular: false,
    },
  ];

  const handlePayment = async () => {
    setIsProcessing(true);

    setTimeout(() => {
      setIsProcessing(false);
      Alert.alert(
        'Payment Successful!',
        `Payment of ₹${rideData?.fare} received successfully.`,
        [{ text: 'Done', onPress: onPaymentSuccess }]
      );
    }, 2000);
  };

  const PaymentMethodCard = ({
    method,
  }: {
    method: typeof paymentMethods[0];
  }) => (
    <TouchableOpacity
      onPress={() => setSelectedMethod(method.id)}
      className={`p-4 rounded-2xl border-2 mb-3 ${
        selectedMethod === method.id
          ? 'border-blue-500 bg-blue-950'
          : 'border-gray-700 bg-gray-900'
      }`}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1">
          <Text className="text-2xl mr-3">{method.icon}</Text>
          <View className="flex-1">
            <View className="flex-row items-center">
              <Text className="font-bold text-white text-base">
                {method.name}
              </Text>
              {method.popular && (
                <View className="ml-2 bg-green-900 px-2 py-1 rounded-full">
                  <Text className="text-green-400 text-xs font-medium">
                    Popular
                  </Text>
                </View>
              )}
            </View>
            <Text className="text-gray-400 text-sm mt-1">
              {method.description}
            </Text>
          </View>
        </View>

        <View
          className={`w-6 h-6 rounded-full border-2 ${
            selectedMethod === method.id
              ? 'border-blue-500 bg-blue-500'
              : 'border-gray-600'
          }`}
        >
          {selectedMethod === method.id && (
            <View className="w-2 h-2 bg-white rounded-full m-auto" />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView className="flex-1 bg-black">

      {/* Header */}
      <View className="bg-black px-6 py-4 border-b border-gray-700 flex-row items-center justify-between">
        <View>
          <Text className="text-2xl font-bold text-white">Payment</Text>
          <Text className="text-gray-400 mt-1">
            Complete your ride payment
          </Text>
        </View>
        <TouchableOpacity onPress={onClose} className="p-2">
          <Text className="text-2xl text-gray-300">✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView className="flex-1 px-6 pt-6">
        {/* Ride Summary */}
        <View className="bg-gray-900 p-5 rounded-2xl border border-gray-700 mb-6">
          <Text className="text-blue-400 font-bold text-lg text-center mb-4">
            Ride Summary
          </Text>

          <View className="space-y-3">
            <View className="flex-row justify-between items-center">
              <Text className="text-gray-400">Base Fare</Text>
              <Text className="text-white font-medium">₹180</Text>
            </View>

            <View className="flex-row justify-between items-center">
              <Text className="text-gray-400">
                Distance ({rideData?.distance?.toFixed(1)} km)
              </Text>
              <Text className="text-white font-medium">₹45</Text>
            </View>

            <View className="flex-row justify-between items-center">
              <Text className="text-gray-400">
                Time ({rideData?.duration} min)
              </Text>
              <Text className="text-white font-medium">₹20</Text>
            </View>

            <View className="border-t border-gray-700 pt-2 mt-2">
              <View className="flex-row justify-between items-center">
                <Text className="text-gray-300 font-medium">Total Amount</Text>
                <Text className="text-blue-400 font-bold text-xl">
                  ₹{rideData?.fare}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Payment Methods */}
        <View className="mb-6">
          <Text className="text-lg font-bold text-white mb-4">
            Choose Payment Method
          </Text>
          {paymentMethods.map((method) => (
            <PaymentMethodCard key={method.id} method={method} />
          ))}
        </View>

        {/* Additional Info for Cash Payment */}
        {selectedMethod === 'cash' && (
          <View className="bg-yellow-900 p-4 rounded-xl border border-yellow-700 mb-6">
            <Text className="text-yellow-300 font-semibold mb-2">
              Cash Payment
            </Text>
            <Text className="text-yellow-200 text-sm">
              Please collect ₹{rideData?.fare} in cash from the customer. Make
              sure to provide the exact change if needed.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Footer Payment Button */}
      <View className="px-6 pb-4 pt-4 bg-gray-950 border-t border-gray-800">
        <TouchableOpacity
          onPress={handlePayment}
          disabled={isProcessing}
          className={`rounded-xl py-4 ${
            isProcessing ? 'bg-gray-600' : 'bg-blue-600'
          }`} 
        >
          {isProcessing ? (
            <View className="flex-row items-center justify-center">
              <Text className="text-white font-bold text-lg mr-2">
                Processing...
              </Text>
            </View>
          ) : (
            <View className="flex-row items-center justify-between px-4">
              <View>
                <Text className="text-white font-bold text-lg">
                  {selectedMethod === 'cash'
                    ? 'Confirm Cash Received'
                    : 'Confirm Payment'}
                </Text>
                <Text className="text-blue-200 text-sm">Secure transaction</Text>
              </View>
              <Text className="text-white font-bold text-xl">
                ₹{rideData?.fare}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Payment;
