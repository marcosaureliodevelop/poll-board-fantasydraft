import { apiRequest } from './client';

export function fetchPolls() {
  return apiRequest('/polls');
}

export function fetchPoll(pollId) {
  return apiRequest(`/polls/${pollId}`);
}

export function createPoll({ title, options, durationMinutes }) {
  return apiRequest('/polls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, options, duration_minutes: durationMinutes }),
  });
}

export function voteOnPoll(pollId, optionId) {
  return apiRequest(`/polls/${pollId}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ option_id: optionId }),
  });
}
