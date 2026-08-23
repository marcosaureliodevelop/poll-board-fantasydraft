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

  it('keeps the option selected by this browser visually highlighted', () => {
    render(
      <PollCard
        isVoting={false}
        onVote={jest.fn()}
        poll={{
          id: 9,
          title: 'Question with a vote',
          voted_option_ids: [1],
          options: [
            { id: 1, label: 'PHP', votes_count: 1 },
            { id: 2, label: 'JavaScript', votes_count: 0 },
          ],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: /PHP.*voto registrado/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /PHP.*voto registrado/i })).toHaveClass('selected');
    expect(screen.getByRole('button', { name: /JavaScript.*já votou nesta enquete/i })).toBeDisabled();
    expect(screen.getByText(/Seu voto foi registrado/)).toBeInTheDocument();
  });

  it('marks only the uniquely highest-voted option in a closed poll as the winner', () => {
    render(
      <PollCard
        isVoting={false}
        onVote={jest.fn()}
        poll={{
          id: 10,
          title: 'Closed question',
          voted_option_ids: [2],
          is_closed: true,
          closes_at: '2026-01-01T12:00:00.000Z',
          closed_at: '2026-01-01T12:00:00.000Z',
          options: [
            { id: 1, label: 'PHP', votes_count: 3 },
            { id: 2, label: 'JavaScript', votes_count: 1 },
          ],
        }}
      />,
    );

    expect(screen.getByText('ENCERRADA')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /PHP.*opção vencedora/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /PHP.*opção vencedora/i })).toHaveClass('winner');
    expect(screen.getByRole('button', { name: /JavaScript/i })).not.toHaveClass('winner');
    expect(screen.getByRole('button', { name: /JavaScript/i })).toHaveClass('selected');
  });
  it('does not assign a winner when a closed poll is tied', () => {
    render(
      <PollCard
        isVoting={false}
        onVote={jest.fn()}
        poll={{
          id: 11,
          title: 'Tied closed question',
          is_closed: true,
          closes_at: '2026-01-01T12:00:00.000Z',
          closed_at: '2026-01-01T12:00:00.000Z',
          options: [
            { id: 1, label: 'PHP', votes_count: 3 },
            { id: 2, label: 'JavaScript', votes_count: 3 },
          ],
        }}
      />,
    );

    expect(screen.getByRole('button', { name: /PHP/i })).not.toHaveClass('winner');
    expect(screen.getByRole('button', { name: /JavaScript/i })).not.toHaveClass('winner');
  });
});