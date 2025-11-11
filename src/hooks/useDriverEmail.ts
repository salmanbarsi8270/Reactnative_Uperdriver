// hooks/useDriverEmail.ts
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { db } from '../../firebase_confing/firebase';
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from '@react-native-firebase/firestore';

export const useDriverEmail = () => {
  const [driverEmail, setDriverEmail] = useState<any>('');

  useEffect(() => {
    const loadDriverEmail = async () => {
      try {
        const storedUser = await SecureStore.getItemAsync('user');
        if (storedUser) {
          const user = JSON.parse(storedUser);
          setDriverEmail(user.email);
        }
      } catch (error) {
        console.error('Error loading driver email:', error);
      }
    };
    loadDriverEmail();
  }, []);

  return driverEmail;
};

export const useDriverName = () => {
  const [driverData, setDriverData] = useState<any>(null);

  useEffect(() => {
    const fetchName = async () => {
      try {
        const storedUser = await SecureStore.getItemAsync('user');
        if (storedUser) {
          const { email } = JSON.parse(storedUser);
          const q = query(collection(db, 'drivers'), where('email', '==', email));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            const driver = snapshot.docs.map((doc:any) => ({ id: doc.id, ...doc.data() }));
            setDriverData(driver[0]);
          }
        }
      } catch (error) {
        console.error('Error fetching driver name:', error);
      }
    };

    fetchName();
  }, []);

  return driverData;
};

export const usevechiletype = () => {
  const [driverData, setDriverData] = useState<any>(null);

  useEffect(() => {
    const fetchName = async () => {
      try {
        const storedUser = await SecureStore.getItemAsync('user');
        if (storedUser) {
          const { email } = JSON.parse(storedUser);
          const q = query(collection(db, 'uper_drivers'), where('email', '==', email));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            const driver = snapshot.docs.map((doc:any) => ({ id: doc.id, ...doc.data() }));
            setDriverData(driver[0]);
          }
        }
      } catch (error) {
        console.error('Error fetching driver name:', error);
      }
    };

    fetchName();
  }, []);

  return driverData;
};



