-- Ensure postgres and service_role have explicit table and sequence privileges
-- for new RBAC/branch/POS/stock tables created through CLI migration login roles.
begin;

grant all on table
  public.branches,
  public.branch_inventory_stock,
  public.branch_inventory_movements,
  public.legacy_inventory_reconciliation,
  public.pos_transactions,
  public.pos_transaction_items,
  public.pos_transaction_history,
  public.stock_requests,
  public.stock_request_items,
  public.stock_request_history
to postgres, service_role;

grant usage, select on sequence
  public.branch_inventory_movements_id_seq,
  public.pos_transaction_history_id_seq,
  public.stock_request_history_id_seq
to postgres, service_role;

-- Re-verify authenticated/anon RPC and SELECT access stays intact (idempotent)
grant select (id, store_id, code, name, address, phone, is_active, is_default_online, sort_order, created_at, updated_at)
  on public.branches to anon, authenticated;

commit;
