import {useCallback, useEffect, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {getMyRequests} from '../../Services/SafetyServices/SafetyApis';

const POLL_MS = 15000;

/**
 * Live status of one emergency request while its screen is open: reloads
 * every 15 s (only while the screen is focused) so "Acknowledged" and
 * "on the way" appear without the employee doing anything.
 */
const useRequestStatus = requestId => {
  const [request, setRequest] = useState(null);

  const load = useCallback(async () => {
    if (!requestId) {
      return;
    }
    try {
      const list = await getMyRequests();
      const found = list.find(r => r.id === requestId);
      if (found) {
        setRequest(found);
      }
    } catch (e) {}
  }, [requestId]);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  useEffect(() => {
    setRequest(null);
  }, [requestId]);

  return {request, reload: load};
};

export default useRequestStatus;
