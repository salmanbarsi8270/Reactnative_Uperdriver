import { registerRootComponent } from 'expo';
import messaging from "@react-native-firebase/messaging";
import App from './App';

messaging().setBackgroundMessageHandler(async remoteMessage => {
  console.log('📩 Background Message:', remoteMessage);
});

messaging().onMessage(async remoteMessage => {
  console.log('📩 Foreground Message:', remoteMessage);
});

registerRootComponent(App);
