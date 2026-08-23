import { render, screen } from '@testing-library/react';
import App from './App';
import { usePoll } from './hooks/usePoll';
import { usePollList } from './hooks/usePollList';
import { usePollListSocket } from './hooks/usePollListSocket';
import { usePollSocket } from './hooks/usePollSocket';

jest.mock('./hooks/usePoll', () => ({
  usePoll: jest.fn(),
}));

jest.mock('./hooks/usePollList', () => ({
  usePollList: jest.fn(),
}));

jest.mock('./hooks/usePollListSocket', () => ({
  usePollListSocket: jest.fn(),
}));

jest.mock('./hooks/usePollSocket', () => ({
  usePollSocket: jest.fn(),
}));

function mockHooks() {
  usePoll.mockReturnValue({
    poll: {
      id: 12,
      title: 'Enquete em tempo real',
      options: [{ id: 1, label: 'PHP', votes_count: 0 }],
    },
    isLoading: false,
    isCreating: false,
    isVoting: false,
    error: null,
    clearError: jest.fn(),
    loadPoll: jest.fn(),
    refreshPoll: jest.fn(),
    submitNewPoll: jest.fn(),
    vote: jest.fn(),
    applyRealtimeUpdate: jest.fn(),
  });
  usePollList.mockReturnValue({
    polls: [{
      id: 9,
      title: 'Enquete do Mural',
      votes_count: 0,
      closes_at: '2030-01-01T12:10:00.000Z',
      is_closed: false,
    }],
    isLoading: false,
    error: null,
    listSnapshotTime: null,
    clearError: jest.fn(),
    loadPolls: jest.fn(),
    applyRealtimeUpdate: jest.fn(),
  });
  usePollSocket.mockReturnValue('connected');
  usePollListSocket.mockReturnValue('connected');
}

describe('App', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/?poll=12');
    mockHooks();
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    jest.clearAllMocks();
  });

  it('shows only the live poll panel when the URL contains a poll id', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Enquete em tempo real' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar enquete' })).not.toBeInTheDocument();
    expect(screen.queryByText('Já recebeu um código?')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Vote. Acompanhe. Decida.' })).not.toBeInTheDocument();
    expect(usePollList).toHaveBeenCalledWith({ enabled: false });
    expect(usePollListSocket).toHaveBeenCalledWith(false, expect.any(Function), expect.any(Function));
  });

  it('activates the reduced realtime channel only on the home', () => {
    window.history.replaceState({}, '', '/');

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Enquetes criadas' })).toBeInTheDocument();
    expect(screen.getByText('Já recebeu um código?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atualizar lista' })).not.toBeInTheDocument();
    expect(usePollList).toHaveBeenCalledWith({ enabled: true });
    expect(usePollListSocket).toHaveBeenCalledWith(true, expect.any(Function), expect.any(Function));
  });
  it('hides the poll lookup when no poll exists on the home', () => {
    window.history.replaceState({}, '', '/');
    usePollList.mockReturnValue({
      polls: [],
      isLoading: false,
      error: null,
      listSnapshotTime: null,
      clearError: jest.fn(),
      applyRealtimeUpdate: jest.fn(),
    });

    render(<App />);

    expect(screen.queryByText('Já recebeu um código?')).not.toBeInTheDocument();
  });
});