-- The unique(event_id,id) constraint already supplies this exact B-tree.
-- Remove only the redundant index introduced by this milestone. Retain the
-- uniqueness/FK-supporting index, every row, policy, grant and function.
drop index private.conversations_event_idx;
