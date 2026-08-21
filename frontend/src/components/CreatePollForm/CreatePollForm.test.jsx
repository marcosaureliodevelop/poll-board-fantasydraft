import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreatePollForm } from './CreatePollForm';

describe('CreatePollForm', () => {
  it('shows a validation error when the question is empty', async () => {
    const user = userEvent.setup();
    const onCreate = jest.fn();

    render(<CreatePollForm isSubmitting={false} onCreate={onCreate} />);

    await user.click(screen.getByRole('button', { name: 'Publicar enquete' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Escreva a pergunta da enquete.');
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('normalizes and submits a valid poll with two options', async () => {
    const user = userEvent.setup();
    const onCreate = jest.fn().mockResolvedValue({ id: 8 });

    render(<CreatePollForm isSubmitting={false} onCreate={onCreate} />);

    const inputs = screen.getAllByRole('textbox');
    await user.type(inputs[0], '  Question for the team  ');
    await user.type(inputs[1], '  PHP ');
    await user.type(inputs[2], ' JavaScript  ');
    await user.click(screen.getByRole('button', { name: 'Publicar enquete' }));

    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        title: 'Question for the team',
        options: ['PHP', 'JavaScript'],
      });
    });

    expect(screen.getAllByRole('textbox').every((input) => input.value === '')).toBe(true);
  });
});
