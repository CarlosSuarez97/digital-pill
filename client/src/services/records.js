import axios from 'axios';
import { getAuthSession } from './auth';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

function buildAuthHeaders() {
  const session = getAuthSession();
  const token = session?.token;

  return token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : {};
}

export function fetchTreatments() {
  return axios.get(`${API_BASE_URL}/api/treatments`, {
    headers: buildAuthHeaders(),
  });
}

export function fetchHomeDashboard() {
  return axios.get(`${API_BASE_URL}/api/dashboard/home`, {
    headers: buildAuthHeaders(),
  });
}

export function updateDashboardDoseStatus(doseScheduleId, payload) {
  return axios.patch(
    `${API_BASE_URL}/api/dashboard/doses/${doseScheduleId}`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(),
      },
    },
  );
}

export function createTreatment(payload) {
  return axios.post(`${API_BASE_URL}/api/treatments`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function updateTreatment(treatmentId, payload) {
  return axios.patch(`${API_BASE_URL}/api/treatments/${treatmentId}`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function deleteTreatment(treatmentId) {
  return axios.delete(`${API_BASE_URL}/api/treatments/${treatmentId}`, {
    headers: buildAuthHeaders(),
  });
}

export function fetchTreatmentMedications(treatmentId) {
  return axios.get(`${API_BASE_URL}/api/treatments/${treatmentId}/medicines`, {
    headers: buildAuthHeaders(),
  });
}

export function createTreatmentMedication(treatmentId, payload) {
  return axios.post(
    `${API_BASE_URL}/api/treatments/${treatmentId}/medicines`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(),
      },
    },
  );
}

export function deleteTreatmentMedicationSchedule(treatmentId, scheduleId) {
  return axios.delete(
    `${API_BASE_URL}/api/treatments/${treatmentId}/medicines/schedules/${scheduleId}`,
    {
      headers: buildAuthHeaders(),
    },
  );
}

export function fetchMedications() {
  return axios.get(`${API_BASE_URL}/api/medicines`, {
    headers: buildAuthHeaders(),
  });
}

export function createMedication(payload) {
  return axios.post(`${API_BASE_URL}/api/medicines`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function updateMedication(medicationId, payload) {
  return axios.patch(`${API_BASE_URL}/api/medicines/${medicationId}`, payload, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(),
    },
  });
}

export function deleteMedication(medicationId) {
  return axios.delete(`${API_BASE_URL}/api/medicines/${medicationId}`, {
    headers: buildAuthHeaders(),
  });
}
