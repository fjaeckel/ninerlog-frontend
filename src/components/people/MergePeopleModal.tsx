import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormModal } from '../ui/FormModal';
import { MergeForm } from './MergeForm';
import type { Contact } from '../../types/api';

interface MergePeopleModalProps {
  /** The selected people, at least two. */
  contacts: Contact[];
  onClose: () => void;
  onMerged: (name: string) => void;
}

/** The contact with the longest name. */
const fullestName = (contacts: Contact[]) =>
  contacts.reduce((best, c) => (c.name.length > best.name.length ? c : best));

/** Merges people the pilot has selected. */
export function MergePeopleModal({ contacts, onClose, onMerged }: MergePeopleModalProps) {
  const { t } = useTranslation('people');
  const [rewriteInstructorNames, setRewriteInstructorNames] = useState(true);

  return (
    <FormModal open onClose={onClose} title={t('merge.title')}>
      <MergeForm
        contacts={contacts}
        initialTargetId={fullestName(contacts).id}
        rewriteInstructorNames={rewriteInstructorNames}
        onRewriteInstructorNamesChange={setRewriteInstructorNames}
        dismissLabel={t('cancel')}
        onDismiss={onClose}
        onMerged={onMerged}
      />
    </FormModal>
  );
}
