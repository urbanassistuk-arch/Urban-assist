export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          lat: number | null
          line1: string
          line2: string | null
          lng: number | null
          postcode: string
          profile_id: string
        }
        Insert: {
          city: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          lat?: number | null
          line1: string
          line2?: string | null
          lng?: number | null
          postcode: string
          profile_id: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          lat?: number | null
          line1?: string
          line2?: string | null
          lng?: number | null
          postcode?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_permissions: {
        Row: {
          can_manage_admins: boolean
          can_manage_bookings: boolean
          can_manage_kyc: boolean
          can_manage_payments: boolean
          can_manage_promo_codes: boolean
          can_manage_providers: boolean
          can_manage_tickets: boolean
          can_manage_users: boolean
          can_view_audit_log: boolean
          created_at: string
          id: string
          profile_id: string
          updated_at: string
        }
        Insert: {
          can_manage_admins?: boolean
          can_manage_bookings?: boolean
          can_manage_kyc?: boolean
          can_manage_payments?: boolean
          can_manage_promo_codes?: boolean
          can_manage_providers?: boolean
          can_manage_tickets?: boolean
          can_manage_users?: boolean
          can_view_audit_log?: boolean
          created_at?: string
          id?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          can_manage_admins?: boolean
          can_manage_bookings?: boolean
          can_manage_kyc?: boolean
          can_manage_payments?: boolean
          can_manage_promo_codes?: boolean
          can_manage_providers?: boolean
          can_manage_tickets?: boolean
          can_manage_users?: boolean
          can_view_audit_log?: boolean
          created_at?: string
          id?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_permissions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      admin_user_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          role_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_user_roles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "admin_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          id: number
          payload: Json
          profile_id: string | null
          type: string
        }
        Insert: {
          created_at?: string
          id?: number
          payload?: Json
          profile_id?: string | null
          type: string
        }
        Update: {
          created_at?: string
          id?: number
          payload?: Json
          profile_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          ip_address: unknown
          new_data: Json | null
          old_data: Json | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: number
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: number
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_slots: {
        Row: {
          end_time: string
          id: string
          provider_id: string
          start_time: string
          weekday: number
        }
        Insert: {
          end_time: string
          id?: string
          provider_id: string
          start_time: string
          weekday: number
        }
        Update: {
          end_time?: string
          id?: string
          provider_id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "availability_slots_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_integration_outbox: {
        Row: {
          attempts: number
          booking_id: string
          created_at: string
          event_type: string
          external_event_id: string | null
          id: string
          last_error: string | null
          payload: Json
          status: string
          synced_at: string | null
        }
        Insert: {
          attempts?: number
          booking_id: string
          created_at?: string
          event_type: string
          external_event_id?: string | null
          id?: string
          last_error?: string | null
          payload: Json
          status?: string
          synced_at?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string
          created_at?: string
          event_type?: string
          external_event_id?: string | null
          id?: string
          last_error?: string | null
          payload?: Json
          status?: string
          synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_integration_outbox_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_offers: {
        Row: {
          booking_id: string
          decline_reason: string | null
          id: string
          offered_at: string
          provider_id: string
          rank: number
          resolved_by_system: boolean
          responded_at: string | null
          responds_by: string
          status: Database["public"]["Enums"]["offer_status"]
        }
        Insert: {
          booking_id: string
          decline_reason?: string | null
          id?: string
          offered_at?: string
          provider_id: string
          rank: number
          resolved_by_system?: boolean
          responded_at?: string | null
          responds_by: string
          status?: Database["public"]["Enums"]["offer_status"]
        }
        Update: {
          booking_id?: string
          decline_reason?: string | null
          id?: string
          offered_at?: string
          provider_id?: string
          rank?: number
          resolved_by_system?: boolean
          responded_at?: string | null
          responds_by?: string
          status?: Database["public"]["Enums"]["offer_status"]
        }
        Relationships: [
          {
            foreignKeyName: "booking_offers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_offers_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_items: {
        Row: {
          booking_id: string
          created_at: string
          duration_mins: number
          id: string
          name: string
          price_pence: number
          service_sku_id: string
        }
        Insert: {
          booking_id: string
          created_at?: string
          duration_mins: number
          id?: string
          name: string
          price_pence: number
          service_sku_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          duration_mins?: number
          id?: string
          name?: string
          price_pence?: number
          service_sku_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_items_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_items_service_sku_id_fkey"
            columns: ["service_sku_id"]
            isOneToOne: false
            referencedRelation: "service_skus"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_start_codes: {
        Row: {
          attempt_count: number
          booking_id: string
          code: string
          consumed_at: string | null
          created_at: string
          customer_id: string
          expires_at: string
          last_attempt_at: string | null
          max_attempts: number
        }
        Insert: {
          attempt_count?: number
          booking_id: string
          code: string
          consumed_at?: string | null
          created_at?: string
          customer_id: string
          expires_at?: string
          last_attempt_at?: string | null
          max_attempts?: number
        }
        Update: {
          attempt_count?: number
          booking_id?: string
          code?: string
          consumed_at?: string | null
          created_at?: string
          customer_id?: string
          expires_at?: string
          last_attempt_at?: string | null
          max_attempts?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_start_codes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_start_codes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_status_logs: {
        Row: {
          action_type: string
          admin_user_id: string | null
          booking_id: string
          context: Json
          created_at: string
          from_status: string | null
          id: number
          previous_provider_id: string | null
          provider_id: string | null
          reason: string | null
          strategy: string
          to_status: string
        }
        Insert: {
          action_type: string
          admin_user_id?: string | null
          booking_id: string
          context?: Json
          created_at?: string
          from_status?: string | null
          id?: number
          previous_provider_id?: string | null
          provider_id?: string | null
          reason?: string | null
          strategy?: string
          to_status: string
        }
        Update: {
          action_type?: string
          admin_user_id?: string | null
          booking_id?: string
          context?: Json
          created_at?: string
          from_status?: string | null
          id?: number
          previous_provider_id?: string | null
          provider_id?: string | null
          reason?: string | null
          strategy?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_status_logs_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_status_logs_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_status_logs_previous_provider_id_fkey"
            columns: ["previous_provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_status_logs_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          address_id: string
          arrived_at: string | null
          base_price_pence: number | null
          cancellation_reason: string | null
          cancelled_at: string | null
          category_id: string
          completed_at: string | null
          completion_report: string | null
          created_at: string
          customer_id: string
          discount_pence: number
          duration_mins: number
          ends_at: string
          id: string
          matched_at: string | null
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payout_held_at: string | null
          payout_hold_reason: string | null
          preferred_provider_id: string | null
          price_pence: number
          promo_code_id: string | null
          provider_id: string | null
          provider_service_id: string | null
          scheduled_at: string
          service_sku_id: string | null
          short_code: string
          started_at: string | null
          status: Database["public"]["Enums"]["booking_status"]
          total_pence: number
          vat_pence: number
          wallet_applied_pence: number
        }
        Insert: {
          address_id: string
          arrived_at?: string | null
          base_price_pence?: number | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          category_id: string
          completed_at?: string | null
          completion_report?: string | null
          created_at?: string
          customer_id: string
          discount_pence?: number
          duration_mins?: number
          ends_at: string
          id?: string
          matched_at?: string | null
          notes?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payout_held_at?: string | null
          payout_hold_reason?: string | null
          preferred_provider_id?: string | null
          price_pence: number
          promo_code_id?: string | null
          provider_id?: string | null
          provider_service_id?: string | null
          scheduled_at: string
          service_sku_id?: string | null
          short_code?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_pence: number
          vat_pence: number
          wallet_applied_pence?: number
        }
        Update: {
          address_id?: string
          arrived_at?: string | null
          base_price_pence?: number | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          category_id?: string
          completed_at?: string | null
          completion_report?: string | null
          created_at?: string
          customer_id?: string
          discount_pence?: number
          duration_mins?: number
          ends_at?: string
          id?: string
          matched_at?: string | null
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payout_held_at?: string | null
          payout_hold_reason?: string | null
          preferred_provider_id?: string | null
          price_pence?: number
          promo_code_id?: string | null
          provider_id?: string | null
          provider_service_id?: string | null
          scheduled_at?: string
          service_sku_id?: string | null
          short_code?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_pence?: number
          vat_pence?: number
          wallet_applied_pence?: number
        }
        Relationships: [
          {
            foreignKeyName: "bookings_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_preferred_provider_id_fkey"
            columns: ["preferred_provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_provider_service_id_fkey"
            columns: ["provider_service_id"]
            isOneToOne: false
            referencedRelation: "provider_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_sku_id_fkey"
            columns: ["service_sku_id"]
            isOneToOne: false
            referencedRelation: "service_skus"
            referencedColumns: ["id"]
          },
        ]
      }
      chef_bookings: {
        Row: {
          address: string
          admin_notes: string | null
          assigned_chef: string | null
          booking_id: string | null
          budget_indication: string | null
          chef_payout_pence: number | null
          created_at: string
          cuisine: string[]
          cuisine_preferences: string | null
          customer_id: string
          dietary_requirements: string | null
          dishes_count: number
          event_date: string
          event_type: string
          guest_count: number
          helpers_count: number
          id: string
          notes: string | null
          postcode: string | null
          quote_summary: string | null
          quoted_price_pence: number | null
          status: string
          time_slot: string
          updated_at: string
          venue_type: string
        }
        Insert: {
          address?: string
          admin_notes?: string | null
          assigned_chef?: string | null
          booking_id?: string | null
          budget_indication?: string | null
          chef_payout_pence?: number | null
          created_at?: string
          cuisine?: string[]
          cuisine_preferences?: string | null
          customer_id: string
          dietary_requirements?: string | null
          dishes_count?: number
          event_date: string
          event_type: string
          guest_count: number
          helpers_count?: number
          id?: string
          notes?: string | null
          postcode?: string | null
          quote_summary?: string | null
          quoted_price_pence?: number | null
          status?: string
          time_slot?: string
          updated_at?: string
          venue_type?: string
        }
        Update: {
          address?: string
          admin_notes?: string | null
          assigned_chef?: string | null
          booking_id?: string | null
          budget_indication?: string | null
          chef_payout_pence?: number | null
          created_at?: string
          cuisine?: string[]
          cuisine_preferences?: string | null
          customer_id?: string
          dietary_requirements?: string | null
          dishes_count?: number
          event_date?: string
          event_type?: string
          guest_count?: number
          helpers_count?: number
          id?: string
          notes?: string | null
          postcode?: string | null
          quote_summary?: string | null
          quoted_price_pence?: number | null
          status?: string
          time_slot?: string
          updated_at?: string
          venue_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "chef_enquiries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chef_enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_rules: {
        Row: {
          category_id: string | null
          id: string
          rate_bps: number
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          id?: string
          rate_bps: number
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          id?: string
          rate_bps?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commission_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: true
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          customer_id: string
          provider_id: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          provider_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fcm_tokens: {
        Row: {
          device: string | null
          profile_id: string
          token: string
          updated_at: string
        }
        Insert: {
          device?: string | null
          profile_id: string
          token: string
          updated_at?: string
        }
        Update: {
          device?: string | null
          profile_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fcm_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          booking_id: string
          content: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          booking_id: string
          content: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          booking_id?: string
          content?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_delivery_outbox: {
        Row: {
          attempts: number
          available_at: string
          channel: string
          created_at: string
          id: number
          last_error: string | null
          payload: Json
          profile_id: string
          sent_at: string | null
          status: string
          template_code: string
        }
        Insert: {
          attempts?: number
          available_at?: string
          channel: string
          created_at?: string
          id?: number
          last_error?: string | null
          payload?: Json
          profile_id: string
          sent_at?: string | null
          status?: string
          template_code: string
        }
        Update: {
          attempts?: number
          available_at?: string
          channel?: string
          created_at?: string
          id?: number
          last_error?: string | null
          payload?: Json
          profile_id?: string
          sent_at?: string | null
          status?: string
          template_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_delivery_outbox_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          delivered_at: string | null
          delivery_attempts: number
          delivery_error: string | null
          delivery_status: string
          id: string
          last_delivery_attempt_at: string | null
          payload: Json
          profile_id: string
          read_at: string | null
          type: string
        }
        Insert: {
          created_at?: string
          delivered_at?: string | null
          delivery_attempts?: number
          delivery_error?: string | null
          delivery_status?: string
          id?: string
          last_delivery_attempt_at?: string | null
          payload?: Json
          profile_id: string
          read_at?: string | null
          type: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          delivery_attempts?: number
          delivery_error?: string | null
          delivery_status?: string
          id?: string
          last_delivery_attempt_at?: string | null
          payload?: Json
          profile_id?: string
          read_at?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_verifications: {
        Row: {
          attempts: number
          booking_id: string
          code_hash: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invalidated_at: string | null
          purpose: string
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          booking_id: string
          code_hash: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          invalidated_at?: string | null
          purpose?: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          booking_id?: string
          code_hash?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invalidated_at?: string | null
          purpose?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "otp_verifications_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "otp_verifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_pence: number
          booking_id: string
          cash_collected_at: string | null
          created_at: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          status: Database["public"]["Enums"]["payment_status"]
          stripe_payment_intent_id: string | null
          vat_pence: number
        }
        Insert: {
          amount_pence: number
          booking_id: string
          cash_collected_at?: string | null
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_payment_intent_id?: string | null
          vat_pence: number
        }
        Update: {
          amount_pence?: number
          booking_id?: string
          cash_collected_at?: string | null
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_payment_intent_id?: string | null
          vat_pence?: number
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          amount_pence: number
          booking_id: string | null
          created_at: string
          failure_reason: string | null
          id: string
          lease_expires_at: string | null
          period_end: string
          period_start: string
          provider_id: string
          status: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id: string | null
          updated_at: string
        }
        Insert: {
          amount_pence: number
          booking_id?: string | null
          created_at?: string
          failure_reason?: string | null
          id?: string
          lease_expires_at?: string | null
          period_end: string
          period_start: string
          provider_id: string
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_pence?: number
          booking_id?: string | null
          created_at?: string
          failure_reason?: string | null
          id?: string
          lease_expires_at?: string | null
          period_end?: string
          period_start?: string
          provider_id?: string
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_modifiers: {
        Row: {
          adjustment_percent: number
          category_id: string | null
          created_at: string
          end_hour: number | null
          id: string
          is_active: boolean
          label: string
          postcode_prefix: string | null
          start_hour: number | null
          updated_at: string
        }
        Insert: {
          adjustment_percent: number
          category_id?: string | null
          created_at?: string
          end_hour?: number | null
          id?: string
          is_active?: boolean
          label: string
          postcode_prefix?: string | null
          start_hour?: number | null
          updated_at?: string
        }
        Update: {
          adjustment_percent?: number
          category_id?: string | null
          created_at?: string
          end_hour?: number | null
          id?: string
          is_active?: boolean
          label?: string
          postcode_prefix?: string | null
          start_hour?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_modifiers_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          acceptance_rate: number
          avatar_url: string | null
          bg_consent: boolean
          bio: string | null
          business_name: string | null
          created_at: string
          dbs_verified_until: string | null
          email: string | null
          full_name: string | null
          id: string
          is_blocked: boolean
          is_online: boolean
          kyc_decided_at: string | null
          kyc_status: Database["public"]["Enums"]["kyc_status"]
          last_seen_at: string | null
          notification_prefs: Json
          phone: string | null
          rating_avg: number
          rating_count: number
          registration_completed: boolean
          role: Database["public"]["Enums"]["user_role"]
          stripe_account_id: string | null
          travel_radius_miles: number
          years_experience: number
        }
        Insert: {
          acceptance_rate?: number
          avatar_url?: string | null
          bg_consent?: boolean
          bio?: string | null
          business_name?: string | null
          created_at?: string
          dbs_verified_until?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          is_blocked?: boolean
          is_online?: boolean
          kyc_decided_at?: string | null
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          last_seen_at?: string | null
          notification_prefs?: Json
          phone?: string | null
          rating_avg?: number
          rating_count?: number
          registration_completed?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          stripe_account_id?: string | null
          travel_radius_miles?: number
          years_experience?: number
        }
        Update: {
          acceptance_rate?: number
          avatar_url?: string | null
          bg_consent?: boolean
          bio?: string | null
          business_name?: string | null
          created_at?: string
          dbs_verified_until?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          is_blocked?: boolean
          is_online?: boolean
          kyc_decided_at?: string | null
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          last_seen_at?: string | null
          notification_prefs?: Json
          phone?: string | null
          rating_avg?: number
          rating_count?: number
          registration_completed?: boolean
          role?: Database["public"]["Enums"]["user_role"]
          stripe_account_id?: string | null
          travel_radius_miles?: number
          years_experience?: number
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          code: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          max_redemptions: number | null
          redemption_count: number
        }
        Insert: {
          code: string
          discount_type: string
          discount_value: number
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          redemption_count?: number
        }
        Update: {
          code?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_redemptions?: number | null
          redemption_count?: number
        }
        Relationships: []
      }
      provider_admin_notes: {
        Row: {
          admin_user_id: string | null
          created_at: string
          id: number
          note: string
          provider_id: string
        }
        Insert: {
          admin_user_id?: string | null
          created_at?: string
          id?: number
          note: string
          provider_id: string
        }
        Update: {
          admin_user_id?: string | null
          created_at?: string
          id?: number
          note?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_admin_notes_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_admin_notes_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_category_eligibility: {
        Row: {
          category_id: string
          completed_modules: number
          is_eligible: boolean
          provider_id: string
          required_modules: number
          updated_at: string
        }
        Insert: {
          category_id: string
          completed_modules?: number
          is_eligible?: boolean
          provider_id: string
          required_modules?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          completed_modules?: number
          is_eligible?: boolean
          provider_id?: string
          required_modules?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_category_eligibility_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_category_eligibility_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_documents: {
        Row: {
          dbs_level: string | null
          doc_type: string
          expires_at: string | null
          id: string
          issued_on: string | null
          provider_id: string
          purged_at: string | null
          storage_path: string | null
          uploaded_at: string
        }
        Insert: {
          dbs_level?: string | null
          doc_type: string
          expires_at?: string | null
          id?: string
          issued_on?: string | null
          provider_id: string
          purged_at?: string | null
          storage_path?: string | null
          uploaded_at?: string
        }
        Update: {
          dbs_level?: string | null
          doc_type?: string
          expires_at?: string | null
          id?: string
          issued_on?: string | null
          provider_id?: string
          purged_at?: string | null
          storage_path?: string | null
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_documents_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_job_events: {
        Row: {
          booking_id: string
          client_event_id: string
          occurred_at: string
          provider_id: string
          received_at: string
          status: string
        }
        Insert: {
          booking_id: string
          client_event_id: string
          occurred_at: string
          provider_id: string
          received_at?: string
          status: string
        }
        Update: {
          booking_id?: string
          client_event_id?: string
          occurred_at?: string
          provider_id?: string
          received_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_job_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_job_events_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_location: {
        Row: {
          lat: number
          lng: number
          provider_id: string
          updated_at: string
        }
        Insert: {
          lat: number
          lng: number
          provider_id: string
          updated_at?: string
        }
        Update: {
          lat?: number
          lng?: number
          provider_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_location_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_sensitive_details: {
        Row: {
          bank_account_holder_name: string | null
          bank_account_number: string | null
          bank_sort_code: string | null
          created_at: string
          date_of_birth: string | null
          nino: string | null
          provider_id: string
          updated_at: string
          utr_number: string | null
        }
        Insert: {
          bank_account_holder_name?: string | null
          bank_account_number?: string | null
          bank_sort_code?: string | null
          created_at?: string
          date_of_birth?: string | null
          nino?: string | null
          provider_id: string
          updated_at?: string
          utr_number?: string | null
        }
        Update: {
          bank_account_holder_name?: string | null
          bank_account_number?: string | null
          bank_sort_code?: string | null
          created_at?: string
          date_of_birth?: string | null
          nino?: string | null
          provider_id?: string
          updated_at?: string
          utr_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "provider_sensitive_details_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_service_areas: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          id: string
          postcode_pattern: string
          provider_id: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          postcode_pattern: string
          provider_id: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          postcode_pattern?: string
          provider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_service_areas_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_service_areas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_service_areas_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_services: {
        Row: {
          category_id: string
          created_at: string
          duration_mins: number
          id: string
          is_active: boolean
          price_pence: number
          provider_id: string
          sku_id: string | null
          title: string
        }
        Insert: {
          category_id: string
          created_at?: string
          duration_mins?: number
          id?: string
          is_active?: boolean
          price_pence: number
          provider_id: string
          sku_id?: string | null
          title: string
        }
        Update: {
          category_id?: string
          created_at?: string
          duration_mins?: number
          id?: string
          is_active?: boolean
          price_pence?: number
          provider_id?: string
          sku_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_services_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_services_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_services_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "service_skus"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_training_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          due_at: string | null
          id: string
          item_id: string
          provider_id: string
          required: boolean
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          due_at?: string | null
          id?: string
          item_id: string
          provider_id: string
          required?: boolean
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          due_at?: string | null
          id?: string
          item_id?: string
          provider_id?: string
          required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "provider_training_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_training_assignments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "training_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_training_assignments_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_training_completions: {
        Row: {
          completed_at: string
          id: string
          item_id: string
          provider_id: string
          score: number | null
          source: string
          updated_at: string
        }
        Insert: {
          completed_at?: string
          id?: string
          item_id: string
          provider_id: string
          score?: number | null
          source?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string
          id?: string
          item_id?: string
          provider_id?: string
          score?: number | null
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_training_completions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "training_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_training_completions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_training_quiz_attempts: {
        Row: {
          answers: Json
          created_at: string
          id: string
          item_id: string
          passed: boolean
          provider_id: string
          score: number
        }
        Insert: {
          answers?: Json
          created_at?: string
          id?: string
          item_id: string
          passed: boolean
          provider_id: string
          score: number
        }
        Update: {
          answers?: Json
          created_at?: string
          id?: string
          item_id?: string
          passed?: boolean
          provider_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "provider_training_quiz_attempts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "training_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "provider_training_quiz_attempts_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code: string
          credit_pence: number
          credited_at: string | null
          id: string
          owner_id: string
          redeemed_at: string | null
          redeemed_by: string | null
        }
        Insert: {
          code: string
          credit_pence?: number
          credited_at?: string | null
          id?: string
          owner_id: string
          redeemed_at?: string | null
          redeemed_by?: string | null
        }
        Update: {
          code?: string
          credit_pence?: number
          credited_at?: string | null
          id?: string
          owner_id?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_id: string
          booking_id: string
          comment: string | null
          created_at: string
          direction: Database["public"]["Enums"]["review_direction"]
          id: string
          rating: number
          target_id: string
        }
        Insert: {
          author_id: string
          booking_id: string
          comment?: string | null
          created_at?: string
          direction: Database["public"]["Enums"]["review_direction"]
          id?: string
          rating: number
          target_id: string
        }
        Update: {
          author_id?: string
          booking_id?: string
          comment?: string | null
          created_at?: string
          direction?: Database["public"]["Enums"]["review_direction"]
          id?: string
          rating?: number
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_attributes: {
        Row: {
          id: string
          input_type: string
          key: string
          label: string
          options: Json | null
          required: boolean
          sku_id: string
          sort_order: number
        }
        Insert: {
          id?: string
          input_type?: string
          key: string
          label: string
          options?: Json | null
          required?: boolean
          sku_id: string
          sort_order?: number
        }
        Update: {
          id?: string
          input_type?: string
          key?: string
          label?: string
          options?: Json | null
          required?: boolean
          sku_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_attributes_sku_id_fkey"
            columns: ["sku_id"]
            isOneToOne: false
            referencedRelation: "service_skus"
            referencedColumns: ["id"]
          },
        ]
      }
      service_categories: {
        Row: {
          description: string | null
          icon: string | null
          id: string
          max_price_pence: number
          min_price_pence: number
          name: string
          requires_start_otp: boolean
          slug: string
          sort_order: number
        }
        Insert: {
          description?: string | null
          icon?: string | null
          id?: string
          max_price_pence?: number
          min_price_pence?: number
          name: string
          requires_start_otp?: boolean
          slug: string
          sort_order?: number
        }
        Update: {
          description?: string | null
          icon?: string | null
          id?: string
          max_price_pence?: number
          min_price_pence?: number
          name?: string
          requires_start_otp?: boolean
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      service_skus: {
        Row: {
          description: string | null
          duration_mins: number | null
          exclusions: string[]
          id: string
          inclusions: string[]
          is_active: boolean
          is_popular: boolean
          max_price_pence: number
          min_price_pence: number
          name: string
          slug: string
          sort_order: number
          subcategory_id: string
        }
        Insert: {
          description?: string | null
          duration_mins?: number | null
          exclusions?: string[]
          id?: string
          inclusions?: string[]
          is_active?: boolean
          is_popular?: boolean
          max_price_pence?: number
          min_price_pence?: number
          name: string
          slug: string
          sort_order?: number
          subcategory_id: string
        }
        Update: {
          description?: string | null
          duration_mins?: number | null
          exclusions?: string[]
          id?: string
          inclusions?: string[]
          is_active?: boolean
          is_popular?: boolean
          max_price_pence?: number
          min_price_pence?: number
          name?: string
          slug?: string
          sort_order?: number
          subcategory_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_skus_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "service_subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      service_subcategories: {
        Row: {
          category_id: string
          description: string | null
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          category_id: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          category_id?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_subcategories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          event_id: string
          processed_at: string | null
          received_at: string
          type: string
        }
        Insert: {
          event_id: string
          processed_at?: string | null
          received_at?: string
          type: string
        }
        Update: {
          event_id?: string
          processed_at?: string | null
          received_at?: string
          type?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          booking_id: string | null
          category: string
          created_at: string
          description: string
          evidence_url: string | null
          id: string
          raised_by: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["ticket_status"]
        }
        Insert: {
          assigned_to?: string | null
          booking_id?: string | null
          category: string
          created_at?: string
          description: string
          evidence_url?: string | null
          id?: string
          raised_by: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
        }
        Update: {
          assigned_to?: string | null
          booking_id?: string | null
          category?: string
          created_at?: string
          description?: string
          evidence_url?: string | null
          id?: string
          raised_by?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_raised_by_fkey"
            columns: ["raised_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      time_off: {
        Row: {
          end_date: string
          id: string
          provider_id: string
          start_date: string
        }
        Insert: {
          end_date: string
          id?: string
          provider_id: string
          start_date: string
        }
        Update: {
          end_date?: string
          id?: string
          provider_id?: string
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_off_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      training_items: {
        Row: {
          category_id: string | null
          content_url: string | null
          created_at: string
          description: string | null
          estimated_mins: number | null
          gates_category: boolean
          id: string
          is_active: boolean
          is_mandatory: boolean
          kind: string
          pass_score: number | null
          sort_order: number
          title: string
        }
        Insert: {
          category_id?: string | null
          content_url?: string | null
          created_at?: string
          description?: string | null
          estimated_mins?: number | null
          gates_category?: boolean
          id?: string
          is_active?: boolean
          is_mandatory?: boolean
          kind?: string
          pass_score?: number | null
          sort_order?: number
          title: string
        }
        Update: {
          category_id?: string | null
          content_url?: string | null
          created_at?: string
          description?: string | null
          estimated_mins?: number | null
          gates_category?: boolean
          id?: string
          is_active?: boolean
          is_mandatory?: boolean
          kind?: string
          pass_score?: number | null
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      training_quiz_questions: {
        Row: {
          correct_index: number
          created_at: string
          id: string
          is_active: boolean
          item_id: string
          options: Json
          prompt: string
          sort_order: number
        }
        Insert: {
          correct_index: number
          created_at?: string
          id?: string
          is_active?: boolean
          item_id: string
          options: Json
          prompt: string
          sort_order?: number
        }
        Update: {
          correct_index?: number
          created_at?: string
          id?: string
          is_active?: boolean
          item_id?: string
          options?: Json
          prompt?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "training_quiz_questions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "training_items"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_ledger: {
        Row: {
          amount_pence: number
          booking_id: string | null
          created_at: string
          id: number
          profile_id: string
          reason: string
        }
        Insert: {
          amount_pence: number
          booking_id?: string | null
          created_at?: string
          id?: number
          profile_id: string
          reason: string
        }
        Update: {
          amount_pence?: number
          booking_id?: string | null
          created_at?: string
          id?: number
          profile_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_ledger_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: { Args: never; Returns: string }
      _postgis_scripts_pgsql_version: { Args: never; Returns: string }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      admin_add_provider_note: {
        Args: {
          p_actor_user_id: string
          p_ip_address?: unknown
          p_note: string
          p_provider_id: string
          p_user_agent?: string
        }
        Returns: number
      }
      admin_assign_booking: {
        Args: {
          p_actor_user_id: string
          p_booking_id: string
          p_generate_otp?: boolean
          p_ip_address?: unknown
          p_provider_id: string
          p_reason?: string
          p_strategy?: string
          p_user_agent?: string
        }
        Returns: Json
      }
      admin_configure_provider: {
        Args: {
          p_actor_user_id: string
          p_category_ids: string[]
          p_ip_address?: unknown
          p_provider_id: string
          p_service_areas: Json
          p_user_agent?: string
        }
        Returns: Json
      }
      admin_has_permission: { Args: { permission: string }; Returns: boolean }
      admin_set_customer_blocked: {
        Args: {
          p_actor_user_id: string
          p_customer_id: string
          p_ip_address?: unknown
          p_is_blocked: boolean
          p_reason: string
          p_user_agent?: string
        }
        Returns: boolean
      }
      admin_set_provider_blocked: {
        Args: {
          p_actor_user_id: string
          p_ip_address?: unknown
          p_is_blocked: boolean
          p_provider_id: string
          p_reason: string
          p_user_agent?: string
        }
        Returns: boolean
      }
      admin_set_provider_vetting: {
        Args: {
          p_action: string
          p_actor_user_id: string
          p_ip_address?: unknown
          p_provider_id: string
          p_reason: string
          p_user_agent?: string
        }
        Returns: string
      }
      append_admin_action_log: {
        Args: {
          p_action_type: string
          p_actor_role_code: string
          p_actor_user_id: string
          p_context?: Json
          p_entity_id?: string
          p_entity_type: string
          p_ip_address?: unknown
          p_user_agent?: string
        }
        Returns: number
      }
      apply_wallet_credit: {
        Args: {
          p_booking_id: string
          p_max_pence: number
          p_profile_id: string
        }
        Returns: number
      }
      booking_customer_name: { Args: { p_booking_id: string }; Returns: string }
      chef_social_proof: { Args: never; Returns: Json }
      claim_booking_for_provider: {
        Args: { p_booking_id: string; p_provider_id: string }
        Returns: {
          customer_id: string
          id: string
          provider_id: string
          status: Database["public"]["Enums"]["booking_status"]
        }[]
      }
      claim_booking_payout: {
        Args: { p_booking_id: string }
        Returns: {
          amount_pence: number
          claim_state: string
          payout_id: string
          provider_id: string
          stripe_account_id: string
        }[]
      }
      clear_booking_payout_hold: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: undefined
      }
      commission_bps: { Args: { p_category_id: string }; Returns: number }
      disablelongtransactions: { Args: never; Returns: string }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      enablelongtransactions: { Args: never; Returns: string }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      generate_booking_start_code: { Args: never; Returns: string }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      get_admin_action_logs: {
        Args: {
          p_action_type?: string
          p_actor_filter?: string
          p_actor_user_id: string
          p_entity_type?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_to?: string
        }
        Returns: {
          action_type: string
          actor_role_code: string
          actor_user_id: string
          context: Json
          created_at: string
          entity_id: string
          entity_type: string
          id: number
          ip_address: unknown
          user_agent: string
        }[]
      }
      get_admin_analytics: { Args: never; Returns: Json }
      get_admin_financial_dashboard: { Args: never; Returns: Json }
      get_assignment_candidates: {
        Args: { p_booking_id: string }
        Returns: {
          cancellation_rate: number
          completed_jobs: number
          distance_km: number
          earnings_pence: number
          email: string
          full_name: string
          is_available: boolean
          is_preferred: boolean
          jobs_today: number
          last_job_ends_at: string
          last_seen_at: string
          provider_id: string
          rating: number
          repeat_jobs: number
          sku_match: boolean
          training_eligible: boolean
          travel_radius_miles: number
        }[]
      }
      gettransactionid: { Args: never; Returns: unknown }
      has_admin_role: {
        Args: { role_code: string; user_id: string }
        Returns: boolean
      }
      invoke_scheduled_edge_function: {
        Args: { p_path: string }
        Returns: undefined
      }
      is_admin_user: { Args: { user_id: string }; Returns: boolean }
      longtransactionsenabled: { Args: never; Returns: boolean }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: { Args: never; Returns: string }
      postgis_full_version: { Args: never; Returns: string }
      postgis_geos_version: { Args: never; Returns: string }
      postgis_lib_build_date: { Args: never; Returns: string }
      postgis_lib_revision: { Args: never; Returns: string }
      postgis_lib_version: { Args: never; Returns: string }
      postgis_libjson_version: { Args: never; Returns: string }
      postgis_liblwgeom_version: { Args: never; Returns: string }
      postgis_libprotobuf_version: { Args: never; Returns: string }
      postgis_libxml_version: { Args: never; Returns: string }
      postgis_proj_version: { Args: never; Returns: string }
      postgis_scripts_build_date: { Args: never; Returns: string }
      postgis_scripts_installed: { Args: never; Returns: string }
      postgis_scripts_released: { Args: never; Returns: string }
      postgis_svn_version: { Args: never; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: never; Returns: string }
      postgis_wagyu_version: { Args: never; Returns: string }
      provider_has_conflicting_booking: {
        Args: {
          p_ends_at: string
          p_exclude_booking_id?: string
          p_provider_id: string
          p_scheduled_at: string
        }
        Returns: boolean
      }
      provider_is_training_eligible: {
        Args: { p_category_id: string; p_provider_id: string }
        Returns: boolean
      }
      prune_stripe_webhook_events: { Args: never; Returns: undefined }
      record_booking_status_sync: {
        Args: {
          p_actor_user_id: string
          p_error?: string
          p_external_event_id?: string
          p_outbox_id: string
        }
        Returns: undefined
      }
      redeem_promo_code: {
        Args: { p_code: string }
        Returns: {
          discount_type: string
          discount_value: number
          id: string
        }[]
      }
      refresh_provider_training_eligibility: {
        Args: { p_provider_id: string }
        Returns: undefined
      }
      release_promo_code: { Args: { p_promo_id: string }; Returns: undefined }
      role_for_phone: { Args: { p_phone: string }; Returns: string }
      set_admin_user_roles: {
        Args: {
          p_actor_user_id: string
          p_role_codes: string[]
          p_target_user_id: string
        }
        Returns: string[]
      }
      set_booking_payout_hold: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      unlockrows: { Args: { "": string }; Returns: number }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
      user_has_offer_on_booking: {
        Args: { p_booking_id: string }
        Returns: boolean
      }
      user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      user_serves_address: { Args: { p_address_id: string }; Returns: boolean }
      verify_booking_start_code: {
        Args: { p_booking_id: string; p_code: string; p_provider_id: string }
        Returns: string
      }
      wallet_balance: { Args: { p_profile_id: string }; Returns: number }
    }
    Enums: {
      booking_status:
        | "pending_match"
        | "assigned"
        | "on_the_way"
        | "arrived"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "unmatched"
        | "disputed"
      kyc_status: "pending" | "approved" | "rejected"
      offer_status: "pending" | "accepted" | "declined" | "expired"
      payment_method: "card" | "cash"
      payment_status:
        | "pending"
        | "authorized"
        | "succeeded"
        | "failed"
        | "refunded"
      payout_status: "pending" | "paid" | "failed"
      review_direction: "customer_to_provider" | "provider_to_customer"
      ticket_status: "open" | "in_review" | "resolved" | "closed"
      user_role: "customer" | "provider" | "admin"
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      booking_status: [
        "pending_match",
        "assigned",
        "on_the_way",
        "arrived",
        "in_progress",
        "completed",
        "cancelled",
        "unmatched",
        "disputed",
      ],
      kyc_status: ["pending", "approved", "rejected"],
      offer_status: ["pending", "accepted", "declined", "expired"],
      payment_method: ["card", "cash"],
      payment_status: [
        "pending",
        "authorized",
        "succeeded",
        "failed",
        "refunded",
      ],
      payout_status: ["pending", "paid", "failed"],
      review_direction: ["customer_to_provider", "provider_to_customer"],
      ticket_status: ["open", "in_review", "resolved", "closed"],
      user_role: ["customer", "provider", "admin"],
    },
  },
} as const
