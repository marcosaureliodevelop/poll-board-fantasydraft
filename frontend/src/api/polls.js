import { apiRequest } from './client';

export function fetchPoll(pollId) {
  return apiRequest(`/polls/${pollId}`);
}

export function createPoll({ title, options }) {
  return apiRequest('/polls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, options }),
  });
}

export function voteOnPoll(pollId, optionId) {
  return apiRequest(`/polls/${pollId}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ option_id: optionId }),
  });
}
