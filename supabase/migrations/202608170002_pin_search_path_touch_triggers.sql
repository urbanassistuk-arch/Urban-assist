-- Security advisor: function_search_path_mutable
-- Pin search_path on the two remaining trigger functions flagged by the linter.
-- Bodies only touch NEW/columns, but pinning to public prevents search_path
-- hijack when these fire inside SECURITY DEFINER call chains.
alter function public.bookings_touch_matched() set search_path = public;
alter function public.touch_training_completion_updated_at() set search_path = public;
