import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PollList } from './PollList';

const listSnapshotTime = Date.parse('2030-01-01T12:00:00.000Z');

describe('PollList', () => {
  it('shows a static deadline for open polls and votes for closed polls', async () => {
    const user = userEvent.setup();
    const onOpen = jest.fn();

    render(
      <PollList
        isLoading={false}
        listSnapshotTime={listSnapshotTime}
        onOpen={onOpen}
        polls={[
          {
            id: 12,
            title: 'Enquete aberta',
            is_closed: false,
            votes_count: 4,
            closes_at: '2030-01-01T12:10:00.000Z',
          },
          {
            id: 11,
            title: 'Enquete finalizada',
            is_closed: true,
            votes_count: 1,
            closes_at: '2030-01-01T11:00:00.000Z',
          },
        ]}
      />,
    );

    expect(screen.getByText('ABERTA')).toBeInTheDocument();
    expect(screen.getByText('ENCERRADA')).toBeInTheDocument();
    expect(screen.getByText('4 votos')).toBeInTheDocument();
    expect(screen.getByText('1 voto')).toBeInTheDocument();
    expect(screen.getByText('Termina em 10 minutos')).toBeInTheDocument();
    expect(screen.queryByText('Enquete encerrada')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Enquete aberta/i }));

    expect(onOpen).toHaveBeenCalledWith(12);
  });

  it('explains the automatic refresh and does not expose manual refresh controls', () => {
    render(<PollList isLoading={false} onOpen={jest.fn()} polls={[]} />);

    expect(screen.getByText('Votos das enquetes abertas são atualizados automaticamente a cada minuto.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atualizar lista' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Próxima atualização/i)).not.toBeInTheDocument();
  });

  it('shows an empty state after a completed request', () => {
    render(<PollList isLoading={false} onOpen={jest.fn()} polls={[]} />);

    expect(screen.getByText(/Ainda não há enquetes/)).toBeInTheDocument();
  });
});