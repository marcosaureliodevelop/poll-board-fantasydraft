import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PollCard } from './PollCard';

describe('PollCard', () => {
  it('calculates results and sends the selected option to the vote handler', async () => {
    const user = userEvent.setup();
    const onVote = jest.fn();

    render(
      <PollCard
        isVoting={false}
        onVote={onVote}
        poll={{
          id: 8,
          title: 'Which language?',
          options: [
            { id: 1, label: 'PHP', votes_count: 3 },
            { id: 2, label: 'JavaScript', votes_count: 1 },
          ],
        }}
      />,
    );

    expect(screen.getByText('Código #8')).toBeInTheDocument();
    expect(screen.getByText('4 votos')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /PHP/ }));

    expect(onVote).toHaveBeenCalledWith(1);
  });

  it('shows a closed poll as read-only', () => {
    render(
      <PollCard
        isVoting={false}
        onVote={jest.fn()}
        poll={{
          id: 9,
          title: 'Closed question',
          is_closed: true,
          closes_at: '2026-01-01T12:00:00.000Z',
          closed_at: '2026-01-01T12:00:00.000Z',
          options: [{ id: 1, label: 'PHP', votes_count: 1 }],
        }}
      />,
    );

    expect(screen.getByText('ENCERRADA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PHP/ })).toBeDisabled();
  });
});
