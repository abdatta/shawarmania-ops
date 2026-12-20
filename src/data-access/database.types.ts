export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      account_breaks: {
        Row: {
          created_at: string
          deactivated_at: string
          id: string
          person_id: string
          reactivated_at: string
        }
        Insert: {
          created_at?: string
          deactivated_at: string
          id?: string
          person_id: string
          reactivated_at: string
        }
        Update: {
          created_at?: string
          deactivated_at?: string
          id?: string
          person_id?: string
          reactivated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_breaks_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_emails: {
        Row: {
          created_at: string
          email: string
          profile_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_emails_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_invites: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          expires_at: string
          id: string
          issued_at: string
          issued_by: string
          profile_id: string
          purpose: Database["public"]["Enums"]["account_invite_purpose"]
          superseded_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          expires_at: string
          id?: string
          issued_at?: string
          issued_by: string
          profile_id: string
          purpose?: Database["public"]["Enums"]["account_invite_purpose"]
          superseded_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          expires_at?: string
          id?: string
          issued_at?: string
          issued_by?: string
          profile_id?: string
          purpose?: Database["public"]["Enums"]["account_invite_purpose"]
          superseded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_invites_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_invites_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_auth_requests: {
        Row: {
          answered_at: string | null
          attempts: number
          channel: string
          closed_at: string | null
          code: string | null
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          outcome: string | null
          requested_at: string
          requested_by: string | null
          requested_from_outlet_id: string | null
        }
        Insert: {
          answered_at?: string | null
          attempts?: number
          channel: string
          closed_at?: string | null
          code?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          outcome?: string | null
          requested_at?: string
          requested_by?: string | null
          requested_from_outlet_id?: string | null
        }
        Update: {
          answered_at?: string | null
          attempts?: number
          channel?: string
          closed_at?: string | null
          code?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          outcome?: string | null
          requested_at?: string
          requested_by?: string | null
          requested_from_outlet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_auth_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_auth_requests_requested_from_outlet_id_fkey"
            columns: ["requested_from_outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_channel_credentials: {
        Row: {
          channel: string
          created_at: string
          login_identifier_secret_id: string | null
          login_stage: string | null
          login_stage_at: string | null
          session_expires_at: string | null
          session_saved_at: string | null
          session_secret_id: string | null
          updated_at: string
        }
        Insert: {
          channel: string
          created_at?: string
          login_identifier_secret_id?: string | null
          login_stage?: string | null
          login_stage_at?: string | null
          session_expires_at?: string | null
          session_saved_at?: string | null
          session_secret_id?: string | null
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          login_identifier_secret_id?: string | null
          login_stage?: string | null
          login_stage_at?: string | null
          session_expires_at?: string | null
          session_saved_at?: string | null
          session_secret_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      aggregator_channel_days: {
        Row: {
          as_of_at: string | null
          business_date: string
          channel: string
          commission_paise: number | null
          created_at: string
          id: string
          net_paise: number | null
          origin: string
          outlet_id: string
          provisional_commission_paise: number | null
          provisional_revenue_paise: number | null
          revenue_paise: number
          revised_at: string | null
          settlement_state: string
          source_ref: string | null
          superseded_at: string | null
          superseded_commission_paise: number | null
          superseded_revenue_paise: number | null
          updated_at: string
        }
        Insert: {
          as_of_at?: string | null
          business_date: string
          channel: string
          commission_paise?: number | null
          created_at?: string
          id?: string
          net_paise?: number | null
          origin: string
          outlet_id: string
          provisional_commission_paise?: number | null
          provisional_revenue_paise?: number | null
          revenue_paise: number
          revised_at?: string | null
          settlement_state: string
          source_ref?: string | null
          superseded_at?: string | null
          superseded_commission_paise?: number | null
          superseded_revenue_paise?: number | null
          updated_at?: string
        }
        Update: {
          as_of_at?: string | null
          business_date?: string
          channel?: string
          commission_paise?: number | null
          created_at?: string
          id?: string
          net_paise?: number | null
          origin?: string
          outlet_id?: string
          provisional_commission_paise?: number | null
          provisional_revenue_paise?: number | null
          revenue_paise?: number
          revised_at?: string | null
          settlement_state?: string
          source_ref?: string | null
          superseded_at?: string | null
          superseded_commission_paise?: number | null
          superseded_revenue_paise?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_channel_days_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_cycle_deductions: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          amount_paise: number
          channel: string
          created_at: string
          id: string
          kind: string
          outlet_id: string
          period_end: string
          period_start: string
          source_ref: string
          source_system: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          amount_paise: number
          channel: string
          created_at?: string
          id?: string
          kind: string
          outlet_id: string
          period_end: string
          period_start: string
          source_ref: string
          source_system: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          amount_paise?: number
          channel?: string
          created_at?: string
          id?: string
          kind?: string
          outlet_id?: string
          period_end?: string
          period_start?: string
          source_ref?: string
          source_system?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_cycle_deductions_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_cycle_deductions_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_cycle_reconciliations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          accepted_computed_paise: number | null
          accepted_stated_payout_paise: number | null
          bank_status: string | null
          channel: string
          computed_paise: number
          created_at: string
          cycle_end: string
          cycle_start: string
          id: string
          operator_cycle_ref: string
          outcome: string
          outlet_id: string
          stated_payout_paise: number
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          accepted_computed_paise?: number | null
          accepted_stated_payout_paise?: number | null
          bank_status?: string | null
          channel: string
          computed_paise: number
          created_at?: string
          cycle_end: string
          cycle_start: string
          id?: string
          operator_cycle_ref: string
          outcome: string
          outlet_id: string
          stated_payout_paise: number
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          accepted_computed_paise?: number | null
          accepted_stated_payout_paise?: number | null
          bank_status?: string | null
          channel?: string
          computed_paise?: number
          created_at?: string
          cycle_end?: string
          cycle_start?: string
          id?: string
          operator_cycle_ref?: string
          outcome?: string
          outlet_id?: string
          stated_payout_paise?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_cycle_reconciliations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_cycle_reconciliations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_dismissed_duplicates: {
        Row: {
          dismissed_at: string
          dismissed_by: string
          expense_a: string
          expense_b: string
          id: string
          outlet_id: string
        }
        Insert: {
          dismissed_at?: string
          dismissed_by: string
          expense_a: string
          expense_b: string
          id?: string
          outlet_id: string
        }
        Update: {
          dismissed_at?: string
          dismissed_by?: string
          expense_a?: string
          expense_b?: string
          id?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_dismissed_duplicates_dismissed_by_fkey"
            columns: ["dismissed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_dismissed_duplicates_expense_a_fkey"
            columns: ["expense_a"]
            isOneToOne: false
            referencedRelation: "effective_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_dismissed_duplicates_expense_a_fkey"
            columns: ["expense_a"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_dismissed_duplicates_expense_b_fkey"
            columns: ["expense_b"]
            isOneToOne: false
            referencedRelation: "effective_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_dismissed_duplicates_expense_b_fkey"
            columns: ["expense_b"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aggregator_dismissed_duplicates_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      aggregator_sync_runs: {
        Row: {
          channel: string
          created_at: string
          detail: string | null
          finished_at: string | null
          id: string
          outcome: string
          outlet_id: string
          reads_per_day: number | null
          rehearsal: boolean
          started_at: string
          started_by: string | null
          summary: Json | null
        }
        Insert: {
          channel: string
          created_at?: string
          detail?: string | null
          finished_at?: string | null
          id?: string
          outcome: string
          outlet_id: string
          reads_per_day?: number | null
          rehearsal?: boolean
          started_at: string
          started_by?: string | null
          summary?: Json | null
        }
        Update: {
          channel?: string
          created_at?: string
          detail?: string | null
          finished_at?: string | null
          id?: string
          outcome?: string
          outlet_id?: string
          reads_per_day?: number | null
          rehearsal?: boolean
          started_at?: string
          started_by?: string | null
          summary?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "aggregator_sync_runs_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_responses: {
        Row: {
          alert_id: string
          created_at: string
          id: string
          message: string
          responder_profile_id: string
        }
        Insert: {
          alert_id: string
          created_at?: string
          id?: string
          message: string
          responder_profile_id: string
        }
        Update: {
          alert_id?: string
          created_at?: string
          id?: string
          message?: string
          responder_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_responses_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_responses_responder_profile_id_fkey"
            columns: ["responder_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      alerts: {
        Row: {
          category: Database["public"]["Enums"]["alert_category"]
          created_at: string
          id: string
          message: string
          outlet_id: string
          priority: Database["public"]["Enums"]["alert_priority"]
          raised_by: string
          status: Database["public"]["Enums"]["alert_status"]
          subject: string
        }
        Insert: {
          category: Database["public"]["Enums"]["alert_category"]
          created_at?: string
          id?: string
          message: string
          outlet_id: string
          priority?: Database["public"]["Enums"]["alert_priority"]
          raised_by: string
          status?: Database["public"]["Enums"]["alert_status"]
          subject: string
        }
        Update: {
          category?: Database["public"]["Enums"]["alert_category"]
          created_at?: string
          id?: string
          message?: string
          outlet_id?: string
          priority?: Database["public"]["Enums"]["alert_priority"]
          raised_by?: string
          status?: Database["public"]["Enums"]["alert_status"]
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_raised_by_fkey"
            columns: ["raised_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      archived_manual_ledger_days: {
        Row: {
          business_date: string
          cash_added_paise: number
          cash_added_reason: string | null
          cash_removed_paise: number
          cash_removed_reason: string | null
          cash_revenue_paise: number
          counted_cash_paise: number
          created_at: string
          id: string
          note: string | null
          opening_cash_paise: number
          outlet_id: string
          recorded_by: string
          updated_at: string
          updated_by: string | null
          upi_revenue_paise: number
        }
        Insert: {
          business_date: string
          cash_added_paise?: number
          cash_added_reason?: string | null
          cash_removed_paise?: number
          cash_removed_reason?: string | null
          cash_revenue_paise?: number
          counted_cash_paise: number
          created_at?: string
          id?: string
          note?: string | null
          opening_cash_paise: number
          outlet_id: string
          recorded_by?: string
          updated_at?: string
          updated_by?: string | null
          upi_revenue_paise?: number
        }
        Update: {
          business_date?: string
          cash_added_paise?: number
          cash_added_reason?: string | null
          cash_removed_paise?: number
          cash_removed_reason?: string | null
          cash_revenue_paise?: number
          counted_cash_paise?: number
          created_at?: string
          id?: string
          note?: string | null
          opening_cash_paise?: number
          outlet_id?: string
          recorded_by?: string
          updated_at?: string
          updated_by?: string | null
          upi_revenue_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "manual_ledger_days_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_ledger_days_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_ledger_days_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          created_at: string
          ended_on: string | null
          id: string
          outlet_id: string | null
          person_id: string
          role: Database["public"]["Enums"]["app_role"]
          started_on: string
        }
        Insert: {
          created_at?: string
          ended_on?: string | null
          id?: string
          outlet_id?: string | null
          person_id: string
          role: Database["public"]["Enums"]["app_role"]
          started_on?: string
        }
        Update: {
          created_at?: string
          ended_on?: string | null
          id?: string
          outlet_id?: string | null
          person_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          started_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        Insert: {
          approval_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          approver_accuracy_m?: number | null
          approver_distance_m?: number | null
          approver_lat?: number | null
          approver_lng?: number | null
          arrival_deadline?: string | null
          business_date: string
          check_in_accuracy_m?: number | null
          check_in_at?: string | null
          check_in_distance_m?: number | null
          check_in_entered_by?: string | null
          check_in_entered_by_name?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_in_source?:
            | Database["public"]["Enums"]["check_in_source"]
            | null
          created_at?: string
          current_attempt_id?: string | null
          id?: string
          latest_decision_id?: string | null
          outcome_attempt_id?: string | null
          outlet_id: string
          person_id: string
          retry_blocked?: boolean
          state_version?: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        Update: {
          approval_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          approver_accuracy_m?: number | null
          approver_distance_m?: number | null
          approver_lat?: number | null
          approver_lng?: number | null
          arrival_deadline?: string | null
          business_date?: string
          check_in_accuracy_m?: number | null
          check_in_at?: string | null
          check_in_distance_m?: number | null
          check_in_entered_by?: string | null
          check_in_entered_by_name?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_in_source?:
            | Database["public"]["Enums"]["check_in_source"]
            | null
          created_at?: string
          current_attempt_id?: string | null
          id?: string
          latest_decision_id?: string | null
          outcome_attempt_id?: string | null
          outlet_id?: string
          person_id?: string
          retry_blocked?: boolean
          state_version?: number
          status?: Database["public"]["Enums"]["attendance_status"]
        }
        Relationships: [
          {
            foreignKeyName: "attendance_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_check_in_entered_by_fkey"
            columns: ["check_in_entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_current_attempt_fkey"
            columns: ["current_attempt_id"]
            isOneToOne: false
            referencedRelation: "attendance_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_current_attempt_same_day"
            columns: ["current_attempt_id", "id"]
            isOneToOne: false
            referencedRelation: "attendance_attempts"
            referencedColumns: ["id", "attendance_id"]
          },
          {
            foreignKeyName: "attendance_latest_decision_fkey"
            columns: ["latest_decision_id"]
            isOneToOne: false
            referencedRelation: "attendance_decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_latest_decision_same_day"
            columns: ["latest_decision_id", "id"]
            isOneToOne: false
            referencedRelation: "attendance_decisions"
            referencedColumns: ["id", "attendance_id"]
          },
          {
            foreignKeyName: "attendance_outcome_attempt_fkey"
            columns: ["outcome_attempt_id"]
            isOneToOne: false
            referencedRelation: "attendance_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_outcome_attempt_same_day"
            columns: ["outcome_attempt_id", "id"]
            isOneToOne: false
            referencedRelation: "attendance_attempts"
            referencedColumns: ["id", "attendance_id"]
          },
          {
            foreignKeyName: "attendance_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_attempts: {
        Row: {
          accuracy_m: number | null
          arrival_deadline: string
          attempted_at: string
          attendance_id: string
          business_date: string
          created_at: string
          distance_m: number | null
          entered_by: string | null
          entered_by_name: string | null
          id: string
          latitude: number | null
          longitude: number | null
          outlet_id: string
          person_id: string
          request_fingerprint: string
          settled_at: string | null
          source: Database["public"]["Enums"]["check_in_source"]
          superseded_at: string | null
        }
        Insert: {
          accuracy_m?: number | null
          arrival_deadline: string
          attempted_at: string
          attendance_id: string
          business_date: string
          created_at?: string
          distance_m?: number | null
          entered_by?: string | null
          entered_by_name?: string | null
          id: string
          latitude?: number | null
          longitude?: number | null
          outlet_id: string
          person_id: string
          request_fingerprint: string
          settled_at?: string | null
          source: Database["public"]["Enums"]["check_in_source"]
          superseded_at?: string | null
        }
        Update: {
          accuracy_m?: number | null
          arrival_deadline?: string
          attempted_at?: string
          attendance_id?: string
          business_date?: string
          created_at?: string
          distance_m?: number | null
          entered_by?: string | null
          entered_by_name?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          outlet_id?: string
          person_id?: string
          request_fingerprint?: string
          settled_at?: string | null
          source?: Database["public"]["Enums"]["check_in_source"]
          superseded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_attempt_canonical_day"
            columns: ["attendance_id", "person_id", "business_date"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id", "person_id", "business_date"]
          },
          {
            foreignKeyName: "attendance_attempts_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_attempts_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_attempts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_attempts_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_decisions: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          attempt_id: string | null
          attendance_id: string
          business_date: string
          command_id: string | null
          created_at: string
          decided_at: string
          fence_radius_m: number | null
          id: string
          kind: Database["public"]["Enums"]["attendance_decision_kind"]
          manager_accuracy_m: number | null
          manager_distance_m: number | null
          manager_lat: number | null
          manager_lng: number | null
          new_check_in_at: string | null
          new_status: Database["public"]["Enums"]["attendance_status"]
          outlet_id: string
          person_id: string
          prevents_retry: boolean
          previous_check_in_at: string | null
          previous_status: Database["public"]["Enums"]["attendance_status"]
          reason: string | null
          request_fingerprint: string
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          attempt_id?: string | null
          attendance_id: string
          business_date: string
          command_id?: string | null
          created_at?: string
          decided_at?: string
          fence_radius_m?: number | null
          id: string
          kind: Database["public"]["Enums"]["attendance_decision_kind"]
          manager_accuracy_m?: number | null
          manager_distance_m?: number | null
          manager_lat?: number | null
          manager_lng?: number | null
          new_check_in_at?: string | null
          new_status: Database["public"]["Enums"]["attendance_status"]
          outlet_id: string
          person_id: string
          prevents_retry: boolean
          previous_check_in_at?: string | null
          previous_status: Database["public"]["Enums"]["attendance_status"]
          reason?: string | null
          request_fingerprint: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          attempt_id?: string | null
          attendance_id?: string
          business_date?: string
          command_id?: string | null
          created_at?: string
          decided_at?: string
          fence_radius_m?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["attendance_decision_kind"]
          manager_accuracy_m?: number | null
          manager_distance_m?: number | null
          manager_lat?: number | null
          manager_lng?: number | null
          new_check_in_at?: string | null
          new_status?: Database["public"]["Enums"]["attendance_status"]
          outlet_id?: string
          person_id?: string
          prevents_retry?: boolean
          previous_check_in_at?: string | null
          previous_status?: Database["public"]["Enums"]["attendance_status"]
          reason?: string | null
          request_fingerprint?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_decision_attempt_same_day"
            columns: [
              "attempt_id",
              "attendance_id",
              "person_id",
              "business_date",
            ]
            isOneToOne: false
            referencedRelation: "attendance_attempts"
            referencedColumns: [
              "id",
              "attendance_id",
              "person_id",
              "business_date",
            ]
          },
          {
            foreignKeyName: "attendance_decision_canonical_day"
            columns: ["attendance_id", "person_id", "business_date"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id", "person_id", "business_date"]
          },
          {
            foreignKeyName: "attendance_decisions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_decisions_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_decisions_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_decisions_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_discounts: {
        Row: {
          amount_paise: number
          basis: Database["public"]["Enums"]["discount_basis"]
          bill_id: string
          created_at: string
          id: string
          outlet_id: string
          source: Database["public"]["Enums"]["discount_row_source"]
          value_bp: number | null
          value_paise: number | null
        }
        Insert: {
          amount_paise: number
          basis: Database["public"]["Enums"]["discount_basis"]
          bill_id: string
          created_at?: string
          id?: string
          outlet_id: string
          source?: Database["public"]["Enums"]["discount_row_source"]
          value_bp?: number | null
          value_paise?: number | null
        }
        Update: {
          amount_paise?: number
          basis?: Database["public"]["Enums"]["discount_basis"]
          bill_id?: string
          created_at?: string
          id?: string
          outlet_id?: string
          source?: Database["public"]["Enums"]["discount_row_source"]
          value_bp?: number | null
          value_paise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_discounts_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_discounts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_items: {
        Row: {
          bill_id: string
          category_name: string | null
          discount_paise: number
          discount_percent_bp: number | null
          id: string
          item_name: string
          kind: Database["public"]["Enums"]["line_kind"]
          line_total_paise: number
          menu_item_id: string | null
          quantity: number
          unit_price_paise: number
        }
        Insert: {
          bill_id: string
          category_name?: string | null
          discount_paise?: number
          discount_percent_bp?: number | null
          id?: string
          item_name: string
          kind?: Database["public"]["Enums"]["line_kind"]
          line_total_paise: number
          menu_item_id?: string | null
          quantity: number
          unit_price_paise: number
        }
        Update: {
          bill_id?: string
          category_name?: string | null
          discount_paise?: number
          discount_percent_bp?: number | null
          id?: string
          item_name?: string
          kind?: Database["public"]["Enums"]["line_kind"]
          line_total_paise?: number
          menu_item_id?: string | null
          quantity?: number
          unit_price_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "bill_items_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_number_counters: {
        Row: {
          last_number: number
          outlet_id: string
        }
        Insert: {
          last_number?: number
          outlet_id: string
        }
        Update: {
          last_number?: number
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_number_counters_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: true
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payment_correction_allocations: {
        Row: {
          amount_paise: number
          correction_id: string
          created_at: string
          method: Database["public"]["Enums"]["payment_method"]
          outlet_id: string
        }
        Insert: {
          amount_paise: number
          correction_id: string
          created_at?: string
          method: Database["public"]["Enums"]["payment_method"]
          outlet_id: string
        }
        Update: {
          amount_paise?: number
          correction_id?: string
          created_at?: string
          method?: Database["public"]["Enums"]["payment_method"]
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_payment_correction_allocations_correction_id_fkey"
            columns: ["correction_id"]
            isOneToOne: false
            referencedRelation: "bill_payment_corrections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_correction_allocations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payment_corrections: {
        Row: {
          actor_id: string
          bill_id: string
          client_created_at: string
          command_id: string
          created_at: string
          device_id: string
          id: string
          outlet_id: string
          revision: number
          shift_id: string
        }
        Insert: {
          actor_id: string
          bill_id: string
          client_created_at: string
          command_id: string
          created_at?: string
          device_id: string
          id?: string
          outlet_id: string
          revision: number
          shift_id: string
        }
        Update: {
          actor_id?: string
          bill_id?: string
          client_created_at?: string
          command_id?: string
          created_at?: string
          device_id?: string
          id?: string
          outlet_id?: string
          revision?: number
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_payment_corrections_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_corrections_bill_outlet_fk"
            columns: ["bill_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "outlet_id"]
          },
          {
            foreignKeyName: "bill_payment_corrections_command_id_fkey"
            columns: ["command_id"]
            isOneToOne: true
            referencedRelation: "billing_commands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_corrections_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_corrections_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_corrections_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payments: {
        Row: {
          amount_paise: number
          bill_id: string
          created_at: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          outlet_id: string
        }
        Insert: {
          amount_paise: number
          bill_id: string
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          outlet_id: string
        }
        Update: {
          amount_paise?: number
          bill_id?: string
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_payments_bill_outlet_fk"
            columns: ["bill_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "outlet_id"]
          },
          {
            foreignKeyName: "bill_payments_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_public_link_views: {
        Row: {
          client_address_digest: string | null
          id: string
          token: string
          user_agent: string | null
          viewed_at: string
        }
        Insert: {
          client_address_digest?: string | null
          id?: string
          token: string
          user_agent?: string | null
          viewed_at?: string
        }
        Update: {
          client_address_digest?: string | null
          id?: string
          token?: string
          user_agent?: string | null
          viewed_at?: string
        }
        Relationships: []
      }
      bill_public_links: {
        Row: {
          bill_id: string
          created_at: string
          revoked_at: string | null
          token: string
        }
        Insert: {
          bill_id: string
          created_at?: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          bill_id?: string
          created_at?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_public_links_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_receipt_deliveries: {
        Row: {
          balance_points: number
          bill_id: string
          claimed_at: string | null
          earned_points: number
          failure_code: string | null
          outlet_id: string
          provider_request_id: string | null
          queued_at: string
          reported_at: string | null
          state: string
          submitted_at: string | null
        }
        Insert: {
          balance_points: number
          bill_id: string
          claimed_at?: string | null
          earned_points: number
          failure_code?: string | null
          outlet_id: string
          provider_request_id?: string | null
          queued_at?: string
          reported_at?: string | null
          state?: string
          submitted_at?: string | null
        }
        Update: {
          balance_points?: number
          bill_id?: string
          claimed_at?: string | null
          earned_points?: number
          failure_code?: string | null
          outlet_id?: string
          provider_request_id?: string | null
          queued_at?: string
          reported_at?: string | null
          state?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_receipt_deliveries_bill_outlet_fkey"
            columns: ["bill_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "outlet_id"]
          },
          {
            foreignKeyName: "bill_receipt_deliveries_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_receipt_delivery_settings: {
        Row: {
          enabled: boolean
          enabled_at: string | null
          id: boolean
        }
        Insert: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
        }
        Update: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
        }
        Relationships: []
      }
      billing_attribution_reviews: {
        Row: {
          bill_id: string
          id: string
          original_operator_id: string
          outcome: string
          outlet_id: string
          reason: string | null
          resolved_operator_id: string | null
          reviewed_at: string
          reviewed_by: string
        }
        Insert: {
          bill_id: string
          id?: string
          original_operator_id: string
          outcome: string
          outlet_id: string
          reason?: string | null
          resolved_operator_id?: string | null
          reviewed_at?: string
          reviewed_by: string
        }
        Update: {
          bill_id?: string
          id?: string
          original_operator_id?: string
          outcome?: string
          outlet_id?: string
          reason?: string | null
          resolved_operator_id?: string | null
          reviewed_at?: string
          reviewed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_attribution_reviews_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: true
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_attribution_reviews_original_operator_id_fkey"
            columns: ["original_operator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_attribution_reviews_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_attribution_reviews_resolved_operator_id_fkey"
            columns: ["resolved_operator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_attribution_reviews_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_commands: {
        Row: {
          actor_id: string | null
          attribution_shift_ended_at: string | null
          business_date: string | null
          client_created_at: string
          command_type: string
          device_id: string | null
          id: string
          outlet_id: string
          payload_hash: string
          payment_business_date: string | null
          received_at: string
          recorded_after_shift_end: boolean
          result: Json
          result_category: string
          schema_version: number
          shift_id: string | null
          watermark: number
        }
        Insert: {
          actor_id?: string | null
          attribution_shift_ended_at?: string | null
          business_date?: string | null
          client_created_at: string
          command_type: string
          device_id?: string | null
          id: string
          outlet_id: string
          payload_hash: string
          payment_business_date?: string | null
          received_at?: string
          recorded_after_shift_end?: boolean
          result?: Json
          result_category: string
          schema_version: number
          shift_id?: string | null
          watermark?: never
        }
        Update: {
          actor_id?: string | null
          attribution_shift_ended_at?: string | null
          business_date?: string | null
          client_created_at?: string
          command_type?: string
          device_id?: string | null
          id?: string
          outlet_id?: string
          payload_hash?: string
          payment_business_date?: string | null
          received_at?: string
          recorded_after_shift_end?: boolean
          result?: Json
          result_category?: string
          schema_version?: number
          shift_id?: string | null
          watermark?: never
        }
        Relationships: [
          {
            foreignKeyName: "billing_commands_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_commands_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_commands_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_commands_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_end_of_day_confirmations: {
        Row: {
          business_date: string
          command_watermark: number
          confirmed_at: string
          device_id: string
          id: string
          invalidated_at: string | null
          invalidated_by_command_id: string | null
          outlet_id: string
          shift_id: string
        }
        Insert: {
          business_date: string
          command_watermark: number
          confirmed_at?: string
          device_id: string
          id?: string
          invalidated_at?: string | null
          invalidated_by_command_id?: string | null
          outlet_id: string
          shift_id: string
        }
        Update: {
          business_date?: string
          command_watermark?: number
          confirmed_at?: string
          device_id?: string
          id?: string
          invalidated_at?: string | null
          invalidated_by_command_id?: string | null
          outlet_id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_end_of_day_confirmations_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_end_of_day_confirmations_invalidated_by_command_id_fkey"
            columns: ["invalidated_by_command_id"]
            isOneToOne: false
            referencedRelation: "billing_commands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_end_of_day_confirmations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_end_of_day_confirmations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      bills: {
        Row: {
          attribution_shift_ended_at: string | null
          bill_number: number
          biller_profile_id: string | null
          business_date: string
          counter_device_id: string | null
          counter_shift_id: string | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          customer_tier: Database["public"]["Enums"]["customer_tier"] | null
          discount_paise: number
          entered_at: string | null
          entered_by: string | null
          entry_payload_hash: string | null
          entry_source: string
          id: string
          order_id: string | null
          ordered_at: string
          outlet_id: string
          paid_at: string
          payment_business_date: string
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          pricing_mode: Database["public"]["Enums"]["pricing_mode"]
          recorded_after_shift_end: boolean
          rounding_paise: number
          service_type: Database["public"]["Enums"]["service_type"] | null
          shift_id: string | null
          status: Database["public"]["Enums"]["bill_status"]
          subtotal_paise: number
          synced_at: string
          table_number: number | null
          tax_paise: number
          total_paise: number
          void_kind: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          attribution_shift_ended_at?: string | null
          bill_number?: number
          biller_profile_id?: string | null
          business_date: string
          counter_device_id?: string | null
          counter_shift_id?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_tier?: Database["public"]["Enums"]["customer_tier"] | null
          discount_paise?: number
          entered_at?: string | null
          entered_by?: string | null
          entry_payload_hash?: string | null
          entry_source?: string
          id: string
          order_id?: string | null
          ordered_at?: string
          outlet_id: string
          paid_at?: string
          payment_business_date?: string
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          recorded_after_shift_end?: boolean
          rounding_paise?: number
          service_type?: Database["public"]["Enums"]["service_type"] | null
          shift_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          subtotal_paise: number
          synced_at?: string
          table_number?: number | null
          tax_paise?: number
          total_paise: number
          void_kind?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          attribution_shift_ended_at?: string | null
          bill_number?: number
          biller_profile_id?: string | null
          business_date?: string
          counter_device_id?: string | null
          counter_shift_id?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_tier?: Database["public"]["Enums"]["customer_tier"] | null
          discount_paise?: number
          entered_at?: string | null
          entered_by?: string | null
          entry_payload_hash?: string | null
          entry_source?: string
          id?: string
          order_id?: string | null
          ordered_at?: string
          outlet_id?: string
          paid_at?: string
          payment_business_date?: string
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          recorded_after_shift_end?: boolean
          rounding_paise?: number
          service_type?: Database["public"]["Enums"]["service_type"] | null
          shift_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          subtotal_paise?: number
          synced_at?: string
          table_number?: number | null
          tax_paise?: number
          total_paise?: number
          void_kind?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bills_biller_profile_id_fkey"
            columns: ["biller_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_counter_device_id_fkey"
            columns: ["counter_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_counter_shift_id_fkey"
            columns: ["counter_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_gate_dependencies: {
        Row: {
          depends_on: string
          gate_key: string
        }
        Insert: {
          depends_on: string
          gate_key: string
        }
        Update: {
          depends_on?: string
          gate_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_gate_dependencies_depends_on_fkey"
            columns: ["depends_on"]
            isOneToOne: false
            referencedRelation: "change_gates"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "change_gate_dependencies_gate_key_fkey"
            columns: ["gate_key"]
            isOneToOne: false
            referencedRelation: "change_gates"
            referencedColumns: ["key"]
          },
        ]
      }
      change_gate_events: {
        Row: {
          at: string
          changed_by: string | null
          enabled: boolean
          gate_key: string
          id: string
          reason: string | null
          source: string
        }
        Insert: {
          at?: string
          changed_by?: string | null
          enabled: boolean
          gate_key: string
          id?: string
          reason?: string | null
          source: string
        }
        Update: {
          at?: string
          changed_by?: string | null
          enabled?: boolean
          gate_key?: string
          id?: string
          reason?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_gate_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_gates: {
        Row: {
          change_name: string
          change_number: number | null
          changed_at: string | null
          changed_by: string | null
          code: string
          created_at: string
          enabled: boolean
          key: string
          kind: string
          off_means: string
          on_means: string
          retired_at: string | null
          title: string
        }
        Insert: {
          change_name: string
          change_number?: number | null
          changed_at?: string | null
          changed_by?: string | null
          code: string
          created_at?: string
          enabled?: boolean
          key: string
          kind: string
          off_means: string
          on_means: string
          retired_at?: string | null
          title: string
        }
        Update: {
          change_name?: string
          change_number?: number | null
          changed_at?: string | null
          changed_by?: string | null
          code?: string
          created_at?: string
          enabled?: boolean
          key?: string
          kind?: string
          off_means?: string
          on_means?: string
          retired_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_gates_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_device_history: {
        Row: {
          device_id: string
          id: string
          label: string
          outlet_id: string
          valid_from: string
          valid_to: string | null
        }
        Insert: {
          device_id: string
          id?: string
          label: string
          outlet_id: string
          valid_from: string
          valid_to?: string | null
        }
        Update: {
          device_id?: string
          id?: string
          label?: string
          outlet_id?: string
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "counter_device_history_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_device_history_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_device_setup_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          consumed_device_id: string | null
          expires_at: string
          id: string
          issued_at: string
          issued_by: string
          kind: string
          label: string
          outlet_id: string
          superseded_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          consumed_device_id?: string | null
          expires_at: string
          id?: string
          issued_at?: string
          issued_by: string
          kind?: string
          label: string
          outlet_id: string
          superseded_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          consumed_device_id?: string | null
          expires_at?: string
          id?: string
          issued_at?: string
          issued_by?: string
          kind?: string
          label?: string
          outlet_id?: string
          superseded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "counter_device_setup_codes_consumed_device_id_fkey"
            columns: ["consumed_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_device_setup_codes_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_device_setup_codes_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_devices: {
        Row: {
          id: string
          kind: string
          kitchen_category_ids: string[]
          kitchen_filter_changed_at: string | null
          kitchen_filter_changed_by: string | null
          kitchen_filter_mode: string
          kitchen_sort: string
          label: string
          last_reported_oldest_unresolved_at: string | null
          last_reported_unsent: number
          last_seen_at: string | null
          outlet_id: string
          proof_expires_at: string | null
          removed_at: string | null
          session_proven_at: string | null
          set_up_at: string
          set_up_by: string | null
        }
        Insert: {
          id: string
          kind?: string
          kitchen_category_ids?: string[]
          kitchen_filter_changed_at?: string | null
          kitchen_filter_changed_by?: string | null
          kitchen_filter_mode?: string
          kitchen_sort?: string
          label: string
          last_reported_oldest_unresolved_at?: string | null
          last_reported_unsent?: number
          last_seen_at?: string | null
          outlet_id: string
          proof_expires_at?: string | null
          removed_at?: string | null
          session_proven_at?: string | null
          set_up_at?: string
          set_up_by?: string | null
        }
        Update: {
          id?: string
          kind?: string
          kitchen_category_ids?: string[]
          kitchen_filter_changed_at?: string | null
          kitchen_filter_changed_by?: string | null
          kitchen_filter_mode?: string
          kitchen_sort?: string
          label?: string
          last_reported_oldest_unresolved_at?: string | null
          last_reported_unsent?: number
          last_seen_at?: string | null
          outlet_id?: string
          proof_expires_at?: string | null
          removed_at?: string | null
          session_proven_at?: string | null
          set_up_at?: string
          set_up_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "counter_devices_enrolled_by_fkey"
            columns: ["set_up_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_devices_kitchen_filter_changed_by_fkey"
            columns: ["kitchen_filter_changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_devices_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_shift_requests: {
        Row: {
          attempts: number
          code_hash: string | null
          created_at: string
          device_id: string
          expires_at: string
          id: string
          kind: string
          outlet_id: string
          person_id: string | null
          requested_username: string
          resolution: string | null
          resolved_at: string | null
          shift_id: string | null
        }
        Insert: {
          attempts?: number
          code_hash?: string | null
          created_at?: string
          device_id: string
          expires_at: string
          id?: string
          kind?: string
          outlet_id: string
          person_id?: string | null
          requested_username: string
          resolution?: string | null
          resolved_at?: string | null
          shift_id?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string | null
          created_at?: string
          device_id?: string
          expires_at?: string
          id?: string
          kind?: string
          outlet_id?: string
          person_id?: string | null
          requested_username?: string
          resolution?: string | null
          resolved_at?: string | null
          shift_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "counter_shift_requests_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_shift_requests_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_shift_requests_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      counter_shifts: {
        Row: {
          business_date: string
          device_id: string
          ended_at: string | null
          ended_reason: string | null
          expires_at: string
          id: string
          kind: string
          opened_at: string
          outlet_id: string
          person_id: string
        }
        Insert: {
          business_date: string
          device_id: string
          ended_at?: string | null
          ended_reason?: string | null
          expires_at: string
          id?: string
          kind?: string
          opened_at?: string
          outlet_id: string
          person_id: string
        }
        Update: {
          business_date?: string
          device_id?: string
          ended_at?: string | null
          ended_reason?: string | null
          expires_at?: string
          id?: string
          kind?: string
          opened_at?: string
          outlet_id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "counter_shifts_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_shifts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "counter_shifts_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_lookup_attempts: {
        Row: {
          attempted_at: string
          caller_id: string | null
          id: number
        }
        Insert: {
          attempted_at?: string
          caller_id?: string | null
          id?: never
        }
        Update: {
          attempted_at?: string
          caller_id?: string | null
          id?: never
        }
        Relationships: []
      }
      customer_memberships: {
        Row: {
          counter_device_id: string | null
          customer_id: string
          expires_at: string
          granted_at: string
          granted_by: string
          granted_via: Database["public"]["Enums"]["gold_grant_route"]
          id: string
          outlet_id: string
          reason: string | null
          revoked_at: string | null
          revoked_by: string | null
        }
        Insert: {
          counter_device_id?: string | null
          customer_id: string
          expires_at: string
          granted_at?: string
          granted_by: string
          granted_via?: Database["public"]["Enums"]["gold_grant_route"]
          id?: string
          outlet_id: string
          reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          counter_device_id?: string | null
          customer_id?: string
          expires_at?: string
          granted_at?: string
          granted_by?: string
          granted_via?: Database["public"]["Enums"]["gold_grant_route"]
          id?: string
          outlet_id?: string
          reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_memberships_counter_device_id_fkey"
            columns: ["counter_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_points_entries: {
        Row: {
          balance_after: number
          bill_id: string
          created_at: string
          customer_id: string
          earn_basis_paise: number | null
          earn_block_paise: number | null
          earn_multiplier_x100: number | null
          earn_points_per_block: number | null
          id: string
          kind: Database["public"]["Enums"]["points_entry_kind"]
          outlet_id: string
          points: number
        }
        Insert: {
          balance_after: number
          bill_id: string
          created_at?: string
          customer_id: string
          earn_basis_paise?: number | null
          earn_block_paise?: number | null
          earn_multiplier_x100?: number | null
          earn_points_per_block?: number | null
          id?: string
          kind: Database["public"]["Enums"]["points_entry_kind"]
          outlet_id: string
          points: number
        }
        Update: {
          balance_after?: number
          bill_id?: string
          created_at?: string
          customer_id?: string
          earn_basis_paise?: number | null
          earn_block_paise?: number | null
          earn_multiplier_x100?: number | null
          earn_points_per_block?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["points_entry_kind"]
          outlet_id?: string
          points?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_points_entries_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_points_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_points_entries_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          created_at: string
          id: string
          last_used_at: string
          name: string | null
          phone: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string
          name?: string | null
          phone: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string
          name?: string | null
          phone?: string
        }
        Relationships: []
      }
      delivery_handover_takebacks: {
        Row: {
          handed_over_at: string
          handed_over_by: string
          handover_command_id: string
          id: string
          order_id: string
          outlet_id: string
          reason: string
          taken_back_at: string
          taken_back_by: string
          taken_back_device_id: string
          taken_back_shift_id: string
        }
        Insert: {
          handed_over_at: string
          handed_over_by: string
          handover_command_id: string
          id: string
          order_id: string
          outlet_id: string
          reason: string
          taken_back_at: string
          taken_back_by: string
          taken_back_device_id: string
          taken_back_shift_id: string
        }
        Update: {
          handed_over_at?: string
          handed_over_by?: string
          handover_command_id?: string
          id?: string
          order_id?: string
          outlet_id?: string
          reason?: string
          taken_back_at?: string
          taken_back_by?: string
          taken_back_device_id?: string
          taken_back_shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_handover_takebacks_handed_over_by_fkey"
            columns: ["handed_over_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_handover_takebacks_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_handover_takebacks_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_handover_takebacks_taken_back_by_fkey"
            columns: ["taken_back_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_handover_takebacks_taken_back_device_id_fkey"
            columns: ["taken_back_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_handover_takebacks_taken_back_shift_id_fkey"
            columns: ["taken_back_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_orders: {
        Row: {
          handed_over_at: string | null
          handed_over_by: string | null
          handed_over_device_id: string | null
          handed_over_shift_id: string | null
          handover_command_id: string | null
          handover_prior_ticks: Json | null
          marked_at: string
          order_id: string
          outlet_id: string
        }
        Insert: {
          handed_over_at?: string | null
          handed_over_by?: string | null
          handed_over_device_id?: string | null
          handed_over_shift_id?: string | null
          handover_command_id?: string | null
          handover_prior_ticks?: Json | null
          marked_at: string
          order_id: string
          outlet_id: string
        }
        Update: {
          handed_over_at?: string | null
          handed_over_by?: string | null
          handed_over_device_id?: string | null
          handed_over_shift_id?: string | null
          handover_command_id?: string | null
          handover_prior_ticks?: Json | null
          marked_at?: string
          order_id?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_orders_handed_over_by_fkey"
            columns: ["handed_over_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_orders_handed_over_device_id_fkey"
            columns: ["handed_over_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_orders_handed_over_shift_id_fkey"
            columns: ["handed_over_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_orders_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      device_health: {
        Row: {
          booted_gates: string[]
          build: string
          device_id: string
          failed: number
          outlet_id: string
          reported_at: string
          requests: number
          slowest_ms: number
          window_seconds: number
        }
        Insert: {
          booted_gates?: string[]
          build: string
          device_id: string
          failed: number
          outlet_id: string
          reported_at?: string
          requests: number
          slowest_ms: number
          window_seconds: number
        }
        Update: {
          booted_gates?: string[]
          build?: string
          device_id?: string
          failed?: number
          outlet_id?: string
          reported_at?: string
          requests?: number
          slowest_ms?: number
          window_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "device_health_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: true
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_health_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      drawer_cash_out: {
        Row: {
          amount_paise: number
          away_reason: string | null
          created_at: string
          id: string
          kind: string
          observation_id: string | null
          occurred_at: string
          outlet_id: string
          reason: string | null
          recorded_accuracy_m: number | null
          recorded_by: string
          recorded_distance_m: number | null
          recorded_lat: number | null
          recorded_lng: number | null
          recorded_on_site: boolean
        }
        Insert: {
          amount_paise: number
          away_reason?: string | null
          created_at?: string
          id?: string
          kind: string
          observation_id?: string | null
          occurred_at: string
          outlet_id: string
          reason?: string | null
          recorded_accuracy_m?: number | null
          recorded_by: string
          recorded_distance_m?: number | null
          recorded_lat?: number | null
          recorded_lng?: number | null
          recorded_on_site?: boolean
        }
        Update: {
          amount_paise?: number
          away_reason?: string | null
          created_at?: string
          id?: string
          kind?: string
          observation_id?: string | null
          occurred_at?: string
          outlet_id?: string
          reason?: string | null
          recorded_accuracy_m?: number | null
          recorded_by?: string
          recorded_distance_m?: number | null
          recorded_lat?: number | null
          recorded_lng?: number | null
          recorded_on_site?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "drawer_cash_out_observation_id_fkey"
            columns: ["observation_id"]
            isOneToOne: false
            referencedRelation: "drawer_observations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_cash_out_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_cash_out_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      drawer_observation_adjustments: {
        Row: {
          adjusted_at: string
          adjusted_by: string
          corrected_counted_total_paise: number
          id: string
          observation_id: string
          original_counted_total_paise: number
          outlet_id: string
          reason: string
        }
        Insert: {
          adjusted_at?: string
          adjusted_by: string
          corrected_counted_total_paise: number
          id?: string
          observation_id: string
          original_counted_total_paise: number
          outlet_id: string
          reason: string
        }
        Update: {
          adjusted_at?: string
          adjusted_by?: string
          corrected_counted_total_paise?: number
          id?: string
          observation_id?: string
          original_counted_total_paise?: number
          outlet_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawer_observation_adjustments_adjusted_by_fkey"
            columns: ["adjusted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_observation_adjustments_observation_id_fkey"
            columns: ["observation_id"]
            isOneToOne: false
            referencedRelation: "drawer_observations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_observation_adjustments_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      drawer_observations: {
        Row: {
          away_reason: string | null
          corrected_by: string | null
          counted_at: string
          counted_total_paise: number
          created_at: string
          difference_paise: number | null
          expected_paise: number | null
          id: string
          is_anchor: boolean
          is_approximate: boolean
          is_legacy_imprecise: boolean
          note: string | null
          opening_paise: number | null
          outlet_id: string
          recorded_accuracy_m: number | null
          recorded_at: string
          recorded_by: string
          recorded_distance_m: number | null
          recorded_lat: number | null
          recorded_lng: number | null
          recorded_on_site: boolean
          tolerance_minutes: number
          updated_at: string
        }
        Insert: {
          away_reason?: string | null
          corrected_by?: string | null
          counted_at: string
          counted_total_paise: number
          created_at?: string
          difference_paise?: number | null
          expected_paise?: number | null
          id?: string
          is_anchor?: boolean
          is_approximate: boolean
          is_legacy_imprecise?: boolean
          note?: string | null
          opening_paise?: number | null
          outlet_id: string
          recorded_accuracy_m?: number | null
          recorded_at?: string
          recorded_by: string
          recorded_distance_m?: number | null
          recorded_lat?: number | null
          recorded_lng?: number | null
          recorded_on_site?: boolean
          tolerance_minutes?: number
          updated_at?: string
        }
        Update: {
          away_reason?: string | null
          corrected_by?: string | null
          counted_at?: string
          counted_total_paise?: number
          created_at?: string
          difference_paise?: number | null
          expected_paise?: number | null
          id?: string
          is_anchor?: boolean
          is_approximate?: boolean
          is_legacy_imprecise?: boolean
          note?: string | null
          opening_paise?: number | null
          outlet_id?: string
          recorded_accuracy_m?: number | null
          recorded_at?: string
          recorded_by?: string
          recorded_distance_m?: number | null
          recorded_lat?: number | null
          recorded_lng?: number | null
          recorded_on_site?: boolean
          tolerance_minutes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawer_observations_corrected_by_fkey"
            columns: ["corrected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_observations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_observations_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      drawer_reconciliation_acknowledgements: {
        Row: {
          acknowledged_at: string
          acknowledged_by: string
          id: string
          note: string | null
          observation_id: string
          outlet_id: string
          source_id: string
          source_kind: string
        }
        Insert: {
          acknowledged_at?: string
          acknowledged_by: string
          id?: string
          note?: string | null
          observation_id: string
          outlet_id: string
          source_id: string
          source_kind: string
        }
        Update: {
          acknowledged_at?: string
          acknowledged_by?: string
          id?: string
          note?: string | null
          observation_id?: string
          outlet_id?: string
          source_id?: string
          source_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "drawer_reconciliation_acknowledgements_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_reconciliation_acknowledgements_observation_id_fkey"
            columns: ["observation_id"]
            isOneToOne: false
            referencedRelation: "drawer_observations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawer_reconciliation_acknowledgements_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      email_sign_in_attempts: {
        Row: {
          attempted_at: string
          email_hash: string
          id: number
          ip_hash: string | null
        }
        Insert: {
          attempted_at?: string
          email_hash: string
          id?: never
          ip_hash?: string | null
        }
        Update: {
          attempted_at?: string
          email_hash?: string
          id?: never
          ip_hash?: string | null
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_category_choices: {
        Row: {
          asks_note: boolean
          created_at: string
          created_by: string | null
          id: string
          managers_only: boolean
          name: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          asks_note?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          managers_only?: boolean
          name: string
          sort_order: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          asks_note?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          managers_only?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_category_choices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_category_choices_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_category_operations: {
        Row: {
          expense_rows_moved: number
          id: string
          ledger_rows_moved: number
          name_after: string
          name_before: string
          operation: string
          performed_at: string
          performed_by: string
        }
        Insert: {
          expense_rows_moved: number
          id?: string
          ledger_rows_moved: number
          name_after: string
          name_before: string
          operation: string
          performed_at?: string
          performed_by?: string
        }
        Update: {
          expense_rows_moved?: number
          id?: string
          ledger_rows_moved?: number
          name_after?: string
          name_before?: string
          operation?: string
          performed_at?: string
          performed_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_category_operations_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount_paise: number
          business_date: string
          category: string
          created_at: string
          description: string | null
          id: string
          is_cash: boolean
          occurred_at: string | null
          outlet_id: string
          recorded_away: boolean
          recorded_by: string | null
          shared_cost: boolean
          source_ref: string | null
          source_system: string | null
          updated_at: string
          updated_by: string | null
          voided_at: string | null
          voided_by: string | null
          voided_reason: string | null
        }
        Insert: {
          amount_paise: number
          business_date: string
          category: string
          created_at?: string
          description?: string | null
          id?: string
          is_cash: boolean
          occurred_at?: string | null
          outlet_id: string
          recorded_away?: boolean
          recorded_by?: string | null
          shared_cost?: boolean
          source_ref?: string | null
          source_system?: string | null
          updated_at?: string
          updated_by?: string | null
          voided_at?: string | null
          voided_by?: string | null
          voided_reason?: string | null
        }
        Update: {
          amount_paise?: number
          business_date?: string
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_cash?: boolean
          occurred_at?: string | null
          outlet_id?: string
          recorded_away?: boolean
          recorded_by?: string | null
          shared_cost?: boolean
          source_ref?: string | null
          source_system?: string | null
          updated_at?: string
          updated_by?: string | null
          voided_at?: string | null
          voided_by?: string | null
          voided_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_cost_amounts: {
        Row: {
          amount_paise: number
          created_at: string
          created_by: string
          fixed_cost_id: string
          fixed_cost_payment_id: string | null
          from_month: string
          id: string
          outlet_id: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount_paise: number
          created_at?: string
          created_by?: string
          fixed_cost_id: string
          fixed_cost_payment_id?: string | null
          from_month: string
          id?: string
          outlet_id: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_paise?: number
          created_at?: string
          created_by?: string
          fixed_cost_id?: string
          fixed_cost_payment_id?: string | null
          from_month?: string
          id?: string
          outlet_id?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fixed_cost_amounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_amounts_fixed_cost"
            columns: ["fixed_cost_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "fixed_costs"
            referencedColumns: ["id", "outlet_id"]
          },
          {
            foreignKeyName: "fixed_cost_amounts_fixed_cost_payment_id_fkey"
            columns: ["fixed_cost_payment_id"]
            isOneToOne: false
            referencedRelation: "fixed_cost_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_amounts_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_cost_payments: {
        Row: {
          created_at: string
          created_by: string
          expense_id: string
          fixed_cost_id: string
          id: string
          outlet_id: string
          paid_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string
          expense_id: string
          fixed_cost_id: string
          id?: string
          outlet_id: string
          paid_on: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expense_id?: string
          fixed_cost_id?: string
          id?: string
          outlet_id?: string
          paid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixed_cost_payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_payments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "effective_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_payments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_payments_fixed_cost"
            columns: ["fixed_cost_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "fixed_costs"
            referencedColumns: ["id", "outlet_id"]
          },
        ]
      }
      fixed_cost_settlements: {
        Row: {
          amount_paise: number
          created_at: string
          created_by: string
          fixed_cost_id: string
          fixed_cost_payment_id: string | null
          id: string
          month: string
          outlet_id: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount_paise: number
          created_at?: string
          created_by?: string
          fixed_cost_id: string
          fixed_cost_payment_id?: string | null
          id?: string
          month: string
          outlet_id: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_paise?: number
          created_at?: string
          created_by?: string
          fixed_cost_id?: string
          fixed_cost_payment_id?: string | null
          id?: string
          month?: string
          outlet_id?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fixed_cost_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_settlements_fixed_cost"
            columns: ["fixed_cost_id", "outlet_id"]
            isOneToOne: false
            referencedRelation: "fixed_costs"
            referencedColumns: ["id", "outlet_id"]
          },
          {
            foreignKeyName: "fixed_cost_settlements_fixed_cost_payment_id_fkey"
            columns: ["fixed_cost_payment_id"]
            isOneToOne: false
            referencedRelation: "fixed_cost_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_cost_settlements_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_costs: {
        Row: {
          category: string
          created_at: string
          created_by: string
          id: string
          name: string
          note: string | null
          outlet_id: string
          starts_on: string
          stops_on: string | null
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          created_by?: string
          id?: string
          name: string
          note?: string | null
          outlet_id: string
          starts_on: string
          stops_on?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          note?: string | null
          outlet_id?: string
          starts_on?: string
          stops_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fixed_costs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_costs_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          current_quantity: number
          id: string
          is_active: boolean
          last_updated_at: string
          low_stock_threshold: number
          name: string
          outlet_id: string
          purchase_cost_paise: number
          unit: Database["public"]["Enums"]["inventory_unit"]
        }
        Insert: {
          current_quantity?: number
          id?: string
          is_active?: boolean
          last_updated_at?: string
          low_stock_threshold?: number
          name: string
          outlet_id: string
          purchase_cost_paise?: number
          unit: Database["public"]["Enums"]["inventory_unit"]
        }
        Update: {
          current_quantity?: number
          id?: string
          is_active?: boolean
          last_updated_at?: string
          low_stock_threshold?: number
          name?: string
          outlet_id?: string
          purchase_cost_paise?: number
          unit?: Database["public"]["Enums"]["inventory_unit"]
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          business_date: string
          created_at: string
          id: string
          inventory_item_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note: string | null
          outlet_id: string
          quantity_delta: number
          recorded_by: string
          unit_cost_paise: number | null
        }
        Insert: {
          business_date: string
          created_at?: string
          id?: string
          inventory_item_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          outlet_id: string
          quantity_delta: number
          recorded_by: string
          unit_cost_paise?: number | null
        }
        Update: {
          business_date?: string
          created_at?: string
          id?: string
          inventory_item_id?: string
          movement_type?: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          outlet_id?: string
          quantity_delta?: number
          recorded_by?: string
          unit_cost_paise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_redemption_attempts: {
        Row: {
          attempted_at: string
          id: number
          ip_hash: string | null
        }
        Insert: {
          attempted_at?: string
          id?: never
          ip_hash?: string | null
        }
        Update: {
          attempted_at?: string
          id?: never
          ip_hash?: string | null
        }
        Relationships: []
      }
      kept_order_labels: {
        Row: {
          kept_at: string
          label: string
          order_id: string
          outlet_id: string
        }
        Insert: {
          kept_at: string
          label: string
          order_id: string
          outlet_id: string
        }
        Update: {
          kept_at?: string
          label?: string
          order_id?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kept_order_labels_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kept_order_labels_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_acknowledgements: {
        Row: {
          acked_at: string
          device_id: string
          id: string
          kind: string
          lines: Json
          order_id: string
          order_version: string
          outlet_id: string
          person_id: string
          shift_id: string
        }
        Insert: {
          acked_at?: string
          device_id: string
          id: string
          kind: string
          lines: Json
          order_id: string
          order_version: string
          outlet_id: string
          person_id: string
          shift_id: string
        }
        Update: {
          acked_at?: string
          device_id?: string
          id?: string
          kind?: string
          lines?: Json
          order_id?: string
          order_version?: string
          outlet_id?: string
          person_id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_acknowledgements_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_acknowledgements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_acknowledgements_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_acknowledgements_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_acknowledgements_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_pulses: {
        Row: {
          bumped_at: string
          outlet_id: string
        }
        Insert: {
          bumped_at?: string
          outlet_id: string
        }
        Update: {
          bumped_at?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_pulses_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: true
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_readies: {
        Row: {
          at: string
          device_id: string
          id: string
          lines: Json
          order_id: string
          outlet_id: string
          person_id: string
          shift_id: string
          undoes: string | null
        }
        Insert: {
          at?: string
          device_id: string
          id: string
          lines: Json
          order_id: string
          outlet_id: string
          person_id: string
          shift_id: string
          undoes?: string | null
        }
        Update: {
          at?: string
          device_id?: string
          id?: string
          lines?: Json
          order_id?: string
          outlet_id?: string
          person_id?: string
          shift_id?: string
          undoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_readies_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_readies_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_readies_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_readies_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_readies_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_readies_undoes_fkey"
            columns: ["undoes"]
            isOneToOne: false
            referencedRelation: "kitchen_readies"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_day_verifications: {
        Row: {
          business_date: string
          id: string
          note: string | null
          outlet_id: string
          verified_at: string
          verified_by: string
        }
        Insert: {
          business_date: string
          id?: string
          note?: string | null
          outlet_id: string
          verified_at?: string
          verified_by: string
        }
        Update: {
          business_date?: string
          id?: string
          note?: string | null
          outlet_id?: string
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_day_verifications_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_day_verifications_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaign_batches: {
        Row: {
          batch_no: number
          campaign_id: string
          finished_at: string | null
          released_at: string | null
          released_by: string | null
          state: Database["public"]["Enums"]["marketing_batch_state"]
        }
        Insert: {
          batch_no: number
          campaign_id: string
          finished_at?: string | null
          released_at?: string | null
          released_by?: string | null
          state?: Database["public"]["Enums"]["marketing_batch_state"]
        }
        Update: {
          batch_no?: number
          campaign_id?: string
          finished_at?: string | null
          released_at?: string | null
          released_by?: string | null
          state?: Database["public"]["Enums"]["marketing_batch_state"]
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaign_batches_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaign_batches_released_by_fkey"
            columns: ["released_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaign_recipients: {
        Row: {
          batch_no: number
          campaign_id: string
          claimed_at: string | null
          customer_id: string
          delivered_at: string | null
          failure_code: string | null
          position: number
          read_at: string | null
          sent_at: string | null
          state: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id: string | null
        }
        Insert: {
          batch_no: number
          campaign_id: string
          claimed_at?: string | null
          customer_id: string
          delivered_at?: string | null
          failure_code?: string | null
          position: number
          read_at?: string | null
          sent_at?: string | null
          state?: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id?: string | null
        }
        Update: {
          batch_no?: number
          campaign_id?: string
          claimed_at?: string | null
          customer_id?: string
          delivered_at?: string | null
          failure_code?: string | null
          position?: number
          read_at?: string | null
          sent_at?: string | null
          state?: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaign_recipients_batch_fkey"
            columns: ["campaign_id", "batch_no"]
            isOneToOne: false
            referencedRelation: "marketing_campaign_batches"
            referencedColumns: ["campaign_id", "batch_no"]
          },
          {
            foreignKeyName: "marketing_campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaign_recipients_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaign_tests: {
        Row: {
          body: string
          campaign_id: string
          claimed_at: string | null
          failure_code: string | null
          id: string
          image_path: string | null
          phone: string
          queued_at: string
          queued_by: string
          sent_at: string | null
          seq: number
          state: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id: string | null
        }
        Insert: {
          body: string
          campaign_id: string
          claimed_at?: string | null
          failure_code?: string | null
          id?: string
          image_path?: string | null
          phone: string
          queued_at?: string
          queued_by: string
          sent_at?: string | null
          seq?: never
          state?: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id?: string | null
        }
        Update: {
          body?: string
          campaign_id?: string
          claimed_at?: string | null
          failure_code?: string | null
          id?: string
          image_path?: string | null
          phone?: string
          queued_at?: string
          queued_by?: string
          sent_at?: string | null
          seq?: never
          state?: Database["public"]["Enums"]["marketing_recipient_state"]
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaign_tests_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaign_tests_queued_by_fkey"
            columns: ["queued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaigns: {
        Row: {
          audience: Json | null
          batch_size: number | null
          body: string
          created_at: string
          created_by: string
          finish_notice_sent_at: string | null
          finished_at: string | null
          id: string
          image_path: string | null
          name: string
          not_before: string | null
          paused_reason: string | null
          scheduled_at: string | null
          scheduled_by: string | null
          state: Database["public"]["Enums"]["marketing_campaign_state"]
          test_phones: string[]
        }
        Insert: {
          audience?: Json | null
          batch_size?: number | null
          body?: string
          created_at?: string
          created_by: string
          finish_notice_sent_at?: string | null
          finished_at?: string | null
          id?: string
          image_path?: string | null
          name: string
          not_before?: string | null
          paused_reason?: string | null
          scheduled_at?: string | null
          scheduled_by?: string | null
          state?: Database["public"]["Enums"]["marketing_campaign_state"]
          test_phones?: string[]
        }
        Update: {
          audience?: Json | null
          batch_size?: number | null
          body?: string
          created_at?: string
          created_by?: string
          finish_notice_sent_at?: string | null
          finished_at?: string | null
          id?: string
          image_path?: string | null
          name?: string
          not_before?: string | null
          paused_reason?: string | null
          scheduled_at?: string | null
          scheduled_by?: string | null
          state?: Database["public"]["Enums"]["marketing_campaign_state"]
          test_phones?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_campaigns_scheduled_by_fkey"
            columns: ["scheduled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_sender: {
        Row: {
          batch_size: number
          halt_reason: string | null
          id: boolean
          installation_id: string | null
          last_seen_at: string | null
          linked_number_last4: string | null
          max_gap_seconds: number
          min_gap_seconds: number
          status: Database["public"]["Enums"]["marketing_sender_status"]
          window_end: string
          window_start: string
        }
        Insert: {
          batch_size?: number
          halt_reason?: string | null
          id?: boolean
          installation_id?: string | null
          last_seen_at?: string | null
          linked_number_last4?: string | null
          max_gap_seconds?: number
          min_gap_seconds?: number
          status?: Database["public"]["Enums"]["marketing_sender_status"]
          window_end?: string
          window_start?: string
        }
        Update: {
          batch_size?: number
          halt_reason?: string | null
          id?: boolean
          installation_id?: string | null
          last_seen_at?: string | null
          linked_number_last4?: string | null
          max_gap_seconds?: number
          min_gap_seconds?: number
          status?: Database["public"]["Enums"]["marketing_sender_status"]
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      marketing_stopped: {
        Row: {
          campaign_id: string | null
          customer_id: string
          recorded_by: string | null
          source: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at: string
        }
        Insert: {
          campaign_id?: string | null
          customer_id: string
          recorded_by?: string | null
          source: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at?: string
        }
        Update: {
          campaign_id?: string | null
          customer_id?: string
          recorded_by?: string | null
          source?: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_stopped_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_stopped_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_stopped_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          id: string
          is_active: boolean
          name: string
          outlet_id: string
          sort_order: number
        }
        Insert: {
          id?: string
          is_active?: boolean
          name: string
          outlet_id: string
          sort_order?: number
        }
        Update: {
          id?: string
          is_active?: boolean
          name?: string
          outlet_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_discount_categories: {
        Row: {
          category_id: string
          discount_id: string
        }
        Insert: {
          category_id: string
          discount_id: string
        }
        Update: {
          category_id?: string
          discount_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_discount_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_discount_categories_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "menu_discounts"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_discounts: {
        Row: {
          basis: Database["public"]["Enums"]["discount_basis"]
          created_at: string
          id: string
          is_active: boolean
          outlet_id: string
          value_bp: number | null
          value_paise: number | null
        }
        Insert: {
          basis: Database["public"]["Enums"]["discount_basis"]
          created_at?: string
          id?: string
          is_active?: boolean
          outlet_id: string
          value_bp?: number | null
          value_paise?: number | null
        }
        Update: {
          basis?: Database["public"]["Enums"]["discount_basis"]
          created_at?: string
          id?: string
          is_active?: boolean
          outlet_id?: string
          value_bp?: number | null
          value_paise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_discounts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_highlight_items: {
        Row: {
          item_id: string
          outlet_id: string
          sort_order: number
        }
        Insert: {
          item_id: string
          outlet_id: string
          sort_order: number
        }
        Update: {
          item_id?: string
          outlet_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_highlight_items_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "menu_highlight_sections"
            referencedColumns: ["outlet_id"]
          },
          {
            foreignKeyName: "menu_highlight_items_outlet_id_item_id_fkey"
            columns: ["outlet_id", "item_id"]
            isOneToOne: true
            referencedRelation: "menu_items"
            referencedColumns: ["outlet_id", "id"]
          },
        ]
      }
      menu_highlight_sections: {
        Row: {
          outlet_id: string
          title: string
        }
        Insert: {
          outlet_id: string
          title?: string
        }
        Update: {
          outlet_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_highlight_sections_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: true
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_photos: {
        Row: {
          aspect: string
          item_id: string
          large_crop: Json
          outlet_id: string
          photo_format: string
          photo_key: string
          source_format: string
          source_key: string
          thumb_crop: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          aspect: string
          item_id: string
          large_crop: Json
          outlet_id: string
          photo_format: string
          photo_key: string
          source_format: string
          source_key: string
          thumb_crop: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aspect?: string
          item_id?: string
          large_crop?: Json
          outlet_id?: string
          photo_format?: string
          photo_key?: string
          source_format?: string
          source_key?: string
          thumb_crop?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_photos_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_photos_outlet_id_item_id_fkey"
            columns: ["outlet_id", "item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["outlet_id", "id"]
          },
          {
            foreignKeyName: "menu_item_photos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_available: boolean
          is_veg: boolean
          name: string
          outlet_id: string
          price_paise: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          category_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_available?: boolean
          is_veg?: boolean
          name: string
          outlet_id: string
          price_paise: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_available?: boolean
          is_veg?: boolean
          name?: string
          outlet_id?: string
          price_paise?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      order_discounts: {
        Row: {
          amount_paise: number
          basis: Database["public"]["Enums"]["discount_basis"]
          created_at: string
          id: string
          order_id: string
          outlet_id: string
          source: Database["public"]["Enums"]["discount_row_source"]
          value_bp: number | null
          value_paise: number | null
        }
        Insert: {
          amount_paise: number
          basis: Database["public"]["Enums"]["discount_basis"]
          created_at?: string
          id?: string
          order_id: string
          outlet_id: string
          source?: Database["public"]["Enums"]["discount_row_source"]
          value_bp?: number | null
          value_paise?: number | null
        }
        Update: {
          amount_paise?: number
          basis?: Database["public"]["Enums"]["discount_basis"]
          created_at?: string
          id?: string
          order_id?: string
          outlet_id?: string
          source?: Database["public"]["Enums"]["discount_row_source"]
          value_bp?: number | null
          value_paise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_discounts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_discounts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          category_name: string | null
          discount_paise: number
          discount_percent_bp: number | null
          id: string
          item_name: string
          kind: Database["public"]["Enums"]["line_kind"]
          line_total_paise: number
          menu_item_id: string | null
          note: string | null
          order_id: string
          quantity: number
          unit_price_paise: number
        }
        Insert: {
          category_name?: string | null
          discount_paise?: number
          discount_percent_bp?: number | null
          id: string
          item_name: string
          kind?: Database["public"]["Enums"]["line_kind"]
          line_total_paise: number
          menu_item_id?: string | null
          note?: string | null
          order_id: string
          quantity: number
          unit_price_paise: number
        }
        Update: {
          category_name?: string | null
          discount_paise?: number
          discount_percent_bp?: number | null
          id?: string
          item_name?: string
          kind?: Database["public"]["Enums"]["line_kind"]
          line_total_paise?: number
          menu_item_id?: string | null
          note?: string | null
          order_id?: string
          quantity?: number
          unit_price_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_labels: {
        Row: {
          label: string
          order_id: string
          outlet_id: string
        }
        Insert: {
          label: string
          order_id: string
          outlet_id: string
        }
        Update: {
          label?: string
          order_id?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_labels_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_labels_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      order_line_additions: {
        Row: {
          added_at: string
          order_id: string
          order_item_id: string
          outlet_id: string
        }
        Insert: {
          added_at?: string
          order_id: string
          order_item_id: string
          outlet_id: string
        }
        Update: {
          added_at?: string
          order_id?: string
          order_item_id?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_line_additions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_additions_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_additions_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      order_line_preparations: {
        Row: {
          order_id: string
          order_item_id: string
          outlet_id: string
          person_id: string
          prepared_at: string
          quantity: number
          shift_id: string
        }
        Insert: {
          order_id: string
          order_item_id: string
          outlet_id: string
          person_id: string
          prepared_at: string
          quantity: number
          shift_id: string
        }
        Update: {
          order_id?: string
          order_item_id?: string
          outlet_id?: string
          person_id?: string
          prepared_at?: string
          quantity?: number
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_line_preparations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_preparations_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_preparations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_preparations_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_line_preparations_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      order_number_counters: {
        Row: {
          business_date: string
          last_number: number
          outlet_id: string
        }
        Insert: {
          business_date: string
          last_number?: number
          outlet_id: string
        }
        Update: {
          business_date?: string
          last_number?: number
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_number_counters_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bill_id: string | null
          business_date: string
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_device_id: string | null
          cancelled_shift_id: string | null
          changed_at: string | null
          changed_by: string | null
          changed_shift_id: string | null
          created_at: string
          created_by: string
          created_shift_id: string
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          customer_tier: Database["public"]["Enums"]["customer_tier"] | null
          device_id: string
          discount_paise: number
          id: string
          label: string | null
          order_number: number
          ordered_at: string
          outlet_id: string
          paid_at: string | null
          paid_by: string | null
          paid_shift_id: string | null
          prepared_at: string | null
          prepared_source: string | null
          pricing_mode: Database["public"]["Enums"]["pricing_mode"]
          rounding_paise: number
          service_type: Database["public"]["Enums"]["service_type"] | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal_paise: number
          table_number: number | null
          table_shared: boolean
          tax_paise: number
          total_paise: number
        }
        Insert: {
          bill_id?: string | null
          business_date: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_device_id?: string | null
          cancelled_shift_id?: string | null
          changed_at?: string | null
          changed_by?: string | null
          changed_shift_id?: string | null
          created_at?: string
          created_by: string
          created_shift_id: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_tier?: Database["public"]["Enums"]["customer_tier"] | null
          device_id: string
          discount_paise?: number
          id: string
          label?: string | null
          order_number: number
          ordered_at: string
          outlet_id: string
          paid_at?: string | null
          paid_by?: string | null
          paid_shift_id?: string | null
          prepared_at?: string | null
          prepared_source?: string | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          rounding_paise?: number
          service_type?: Database["public"]["Enums"]["service_type"] | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_paise: number
          table_number?: number | null
          table_shared?: boolean
          tax_paise?: number
          total_paise: number
        }
        Update: {
          bill_id?: string | null
          business_date?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_device_id?: string | null
          cancelled_shift_id?: string | null
          changed_at?: string | null
          changed_by?: string | null
          changed_shift_id?: string | null
          created_at?: string
          created_by?: string
          created_shift_id?: string
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_tier?: Database["public"]["Enums"]["customer_tier"] | null
          device_id?: string
          discount_paise?: number
          id?: string
          label?: string | null
          order_number?: number
          ordered_at?: string
          outlet_id?: string
          paid_at?: string | null
          paid_by?: string | null
          paid_shift_id?: string | null
          prepared_at?: string | null
          prepared_source?: string | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          rounding_paise?: number
          service_type?: Database["public"]["Enums"]["service_type"] | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_paise?: number
          table_number?: number | null
          table_shared?: boolean
          tax_paise?: number
          total_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_cancelled_device_id_fkey"
            columns: ["cancelled_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_cancelled_shift_id_fkey"
            columns: ["cancelled_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_changed_shift_id_fkey"
            columns: ["changed_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_created_shift_id_fkey"
            columns: ["created_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_paid_shift_id_fkey"
            columns: ["paid_shift_id"]
            isOneToOne: false
            referencedRelation: "counter_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      outlet_channel_restaurants: {
        Row: {
          channel: string
          created_at: string
          external_ref: string
          id: string
          label: string | null
          outlet_id: string
          state: string
          updated_at: string
        }
        Insert: {
          channel: string
          created_at?: string
          external_ref: string
          id?: string
          label?: string | null
          outlet_id: string
          state: string
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          external_ref?: string
          id?: string
          label?: string | null
          outlet_id?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outlet_channel_restaurants_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      outlet_channel_sync: {
        Row: {
          channel: string
          created_at: string
          id: string
          outlet_id: string
          synced_from: string
          updated_at: string
        }
        Insert: {
          channel: string
          created_at?: string
          id?: string
          outlet_id: string
          synced_from: string
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          outlet_id?: string
          synced_from?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outlet_channel_sync_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      outlet_gst_registrations: {
        Row: {
          address: string
          created_at: string
          effective_from: string
          gstin: string
          id: string
          legal_name: string
          outlet_id: string
          rate_bp: number
          sac: string
          state_name: string
        }
        Insert: {
          address: string
          created_at?: string
          effective_from: string
          gstin: string
          id?: string
          legal_name: string
          outlet_id: string
          rate_bp: number
          sac: string
          state_name: string
        }
        Update: {
          address?: string
          created_at?: string
          effective_from?: string
          gstin?: string
          id?: string
          legal_name?: string
          outlet_id?: string
          rate_bp?: number
          sac?: string
          state_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "outlet_gst_registrations_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      outlets: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          arrival_deadline?: string
          attendance_blocks_away?: boolean
          attendance_needs_manager?: boolean
          business_day_cutover?: string
          city?: string | null
          code: string
          collect_customer_details?: boolean
          created_at?: string
          delivery_offered?: boolean
          dine_in_offered?: boolean
          discount_presets?: Json
          district?: string | null
          geofence_radius_m?: number
          gold_counter_grant?: boolean
          gold_duration_months?: number
          gold_earn_multiplier_x100?: number
          gold_enabled?: boolean
          gold_threshold_paise?: number | null
          hyperpure_delivery?: boolean
          id?: string
          is_active?: boolean
          latitude?: number | null
          location_accuracy_m?: number | null
          location_captured_at?: string | null
          location_label: string
          longitude?: number | null
          menu_slug?: string
          name: string
          packaging_free_for_gold?: boolean
          packaging_mode?: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise?: number | null
          phone?: string | null
          pincode?: string | null
          points_earn_block_paise?: number | null
          points_earn_per_block?: number | null
          points_enabled?: boolean
          points_gold_use_cap_bp?: number | null
          points_use_cap_bp?: number | null
          review_ask_enabled?: boolean
          review_ask_percent?: number
          review_ask_popup?: boolean
          review_ask_url?: string | null
          table_numbers?: boolean
          takeaway_offered?: boolean
          zomato_res_id?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          arrival_deadline?: string
          attendance_blocks_away?: boolean
          attendance_needs_manager?: boolean
          business_day_cutover?: string
          city?: string | null
          code?: string
          collect_customer_details?: boolean
          created_at?: string
          delivery_offered?: boolean
          dine_in_offered?: boolean
          discount_presets?: Json
          district?: string | null
          geofence_radius_m?: number
          gold_counter_grant?: boolean
          gold_duration_months?: number
          gold_earn_multiplier_x100?: number
          gold_enabled?: boolean
          gold_threshold_paise?: number | null
          hyperpure_delivery?: boolean
          id?: string
          is_active?: boolean
          latitude?: number | null
          location_accuracy_m?: number | null
          location_captured_at?: string | null
          location_label?: string
          longitude?: number | null
          menu_slug?: string
          name?: string
          packaging_free_for_gold?: boolean
          packaging_mode?: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise?: number | null
          phone?: string | null
          pincode?: string | null
          points_earn_block_paise?: number | null
          points_earn_per_block?: number | null
          points_enabled?: boolean
          points_gold_use_cap_bp?: number | null
          points_use_cap_bp?: number | null
          review_ask_enabled?: boolean
          review_ask_percent?: number
          review_ask_popup?: boolean
          review_ask_url?: string | null
          table_numbers?: boolean
          takeaway_offered?: boolean
          zomato_res_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          deactivated_at: string | null
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role_title: string | null
        }
        Insert: {
          created_at?: string
          deactivated_at?: string | null
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role_title?: string | null
        }
        Update: {
          created_at?: string
          deactivated_at?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role_title?: string | null
        }
        Relationships: []
      }
      public_receipt_settings: {
        Row: {
          enabled: boolean
          id: boolean
          viewer_salt: string
        }
        Insert: {
          enabled?: boolean
          id?: boolean
          viewer_salt?: string
        }
        Update: {
          enabled?: boolean
          id?: boolean
          viewer_salt?: string
        }
        Relationships: []
      }
      reserved_expense_categories: {
        Row: {
          category: string
          created_at: string
          guidance: string
          owned_by: string
        }
        Insert: {
          category: string
          created_at?: string
          guidance: string
          owned_by: string
        }
        Update: {
          category?: string
          created_at?: string
          guidance?: string
          owned_by?: string
        }
        Relationships: []
      }
      shifts: {
        Row: {
          biller_profile_id: string
          business_date: string
          closed_at: string | null
          counter_device_id: string
          id: string
          opened_at: string
          outlet_id: string
        }
        Insert: {
          biller_profile_id: string
          business_date: string
          closed_at?: string | null
          counter_device_id: string
          id: string
          opened_at?: string
          outlet_id: string
        }
        Update: {
          biller_profile_id?: string
          business_date?: string
          closed_at?: string | null
          counter_device_id?: string
          id?: string
          opened_at?: string
          outlet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shifts_biller_profile_id_fkey"
            columns: ["biller_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_counter_device_id_fkey"
            columns: ["counter_device_id"]
            isOneToOne: false
            referencedRelation: "counter_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_role_includes: {
        Row: {
          includes: Database["public"]["Enums"]["app_role"]
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          includes: Database["public"]["Enums"]["app_role"]
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          includes?: Database["public"]["Enums"]["app_role"]
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "staff_role_includes_includes_fkey"
            columns: ["includes"]
            isOneToOne: false
            referencedRelation: "staff_roles"
            referencedColumns: ["role"]
          },
          {
            foreignKeyName: "staff_role_includes_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "staff_roles"
            referencedColumns: ["role"]
          },
        ]
      }
      staff_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      supplier_delivery_routes: {
        Row: {
          effective_from: string
          outlet_id: string
          source_system: string
        }
        Insert: {
          effective_from: string
          outlet_id: string
          source_system: string
        }
        Update: {
          effective_from?: string
          outlet_id?: string
          source_system?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_delivery_routes_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      effective_bill_payments: {
        Row: {
          amount_paise: number | null
          bill_id: string | null
          method: Database["public"]["Enums"]["payment_method"] | null
          outlet_id: string | null
          revision: number | null
        }
        Relationships: []
      }
      effective_expenses: {
        Row: {
          amount_paise: number | null
          business_date: string | null
          category: string | null
          created_at: string | null
          description: string | null
          id: string | null
          is_cash: boolean | null
          occurred_at: string | null
          outlet_id: string | null
          recorded_by: string | null
          source_table: string | null
        }
        Insert: {
          amount_paise?: number | null
          business_date?: string | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_cash?: boolean | null
          occurred_at?: string | null
          outlet_id?: string | null
          recorded_by?: string | null
          source_table?: never
        }
        Update: {
          amount_paise?: number | null
          business_date?: string | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string | null
          is_cash?: boolean | null
          occurred_at?: string | null
          outlet_id?: string | null
          recorded_by?: string | null
          source_table?: never
        }
        Relationships: [
          {
            foreignKeyName: "expenses_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "outlets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_aggregator_week: {
        Args: {
          p_channel: string
          p_cycle_end: string
          p_cycle_start: string
          p_outlet_id: string
        }
        Returns: string
      }
      account_actor_may_replace_set: {
        Args: { p_actor_id: string; p_desired: Json; p_profile_id: string }
        Returns: boolean
      }
      account_identifier_facts: {
        Args: never
        Returns: {
          account_email: string
          auth_email: string
          invite_expires_at: string
          invite_purpose: string
          is_active: boolean
          last_sign_in_at: string
          live_assignments: Json
          profile_id: string
          state_fingerprint: string
        }[]
      }
      account_set_active: {
        Args: { p_is_active: boolean; p_profile_id: string }
        Returns: undefined
      }
      account_set_active_v2: {
        Args: { p_is_active: boolean; p_profile_id: string }
        Returns: undefined
      }
      account_stamp_deactivated: {
        Args: { p_profile_id: string }
        Returns: undefined
      }
      account_state_fingerprint: {
        Args: { p_profile_id: string }
        Returns: string
      }
      acknowledge_drawer_exception: {
        Args: {
          p_note?: string
          p_observation_id: string
          p_source_id: string
          p_source_kind: string
        }
        Returns: {
          acknowledged_at: string
          acknowledged_by: string
          id: string
          note: string | null
          observation_id: string
          outlet_id: string
          source_id: string
          source_kind: string
        }
        SetofOptions: {
          from: "*"
          to: "drawer_reconciliation_acknowledgements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      adjust_drawer_observation: {
        Args: {
          p_corrected_counted_total_paise: number
          p_observation_id: string
          p_reason: string
        }
        Returns: {
          adjusted_at: string
          adjusted_by: string
          corrected_counted_total_paise: number
          id: string
          observation_id: string
          original_counted_total_paise: number
          outlet_id: string
          reason: string
        }
        SetofOptions: {
          from: "*"
          to: "drawer_observation_adjustments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      aggregator_credential_health: {
        Args: { p_channel: string }
        Returns: {
          awaiting_code_attempts: number
          awaiting_code_expires_at: string
          awaiting_code_since: string
          has_login_identifier: boolean
          has_session: boolean
          session_expires_at: string
        }[]
      }
      aggregator_credential_health_v2: {
        Args: { p_channel: string }
        Returns: {
          awaiting_code_attempts: number
          awaiting_code_expires_at: string
          awaiting_code_since: string
          has_login_identifier: boolean
          has_session: boolean
          login_stage: string
          login_stage_at: string
          session_expires_at: string
        }[]
      }
      aggregator_credential_health_v3: {
        Args: { p_channel: string }
        Returns: {
          awaiting_code_attempts: number
          awaiting_code_expires_at: string
          awaiting_code_since: string
          has_login_identifier: boolean
          has_session: boolean
          last_signed_in_at: string
          login_stage: string
          login_stage_at: string
          session_expires_at: string
        }[]
      }
      app_account_active: { Args: never; Returns: boolean }
      app_account_email_valid: { Args: { input: string }; Returns: boolean }
      app_acts_as: {
        Args: {
          p_outlet: string
          p_required: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      app_billing_outlet: { Args: never; Returns: string }
      app_business_date: {
        Args: { cutover: string; ts: string }
        Returns: string
      }
      app_business_day_end: {
        Args: { cutover: string; d: string }
        Returns: string
      }
      app_change_gate: { Args: { p_key: string }; Returns: boolean }
      app_counter_device: { Args: never; Returns: string }
      app_counter_device_concerns_me: {
        Args: { p_device: string }
        Returns: boolean
      }
      app_counter_device_outlet: { Args: never; Returns: string }
      app_counter_shift: { Args: never; Returns: string }
      app_counter_shift_operator: { Args: never; Returns: string }
      app_counter_shift_outlet: { Args: never; Returns: string }
      app_customer_directory_outlets: { Args: never; Returns: string[] }
      app_device_ok: { Args: never; Returns: boolean }
      app_distance_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      app_has_role_at: {
        Args: {
          outlet: string
          required: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      app_is_owner: { Args: never; Returns: boolean }
      app_kitchen_shift: { Args: never; Returns: string }
      app_kitchen_shift_outlet: { Args: never; Returns: string }
      app_may_hold_counter_shift: {
        Args: { outlet: string; person: string }
        Returns: boolean
      }
      app_may_look_up_customer: { Args: never; Returns: boolean }
      app_may_manage_person: { Args: { person: string }; Returns: boolean }
      app_may_reach_drawer: { Args: { outlet: string }; Returns: boolean }
      app_may_read_counter_device: {
        Args: { p_device: string }
        Returns: boolean
      }
      app_may_see_person: { Args: { person: string }; Returns: boolean }
      app_may_see_person_v2: { Args: { person: string }; Returns: boolean }
      app_next_cutover: {
        Args: { cutover: string; ts: string }
        Returns: string
      }
      app_normalize_account_email: { Args: { input: string }; Returns: string }
      app_normalize_username: { Args: { input: string }; Returns: string }
      app_outlets_acting_as: {
        Args: { p_required: Database["public"]["Enums"]["app_role"] }
        Returns: string[]
      }
      app_outlets_for: {
        Args: { required: Database["public"]["Enums"]["app_role"] }
        Returns: string[]
      }
      app_person_assigned_at: {
        Args: { outlet: string; person: string }
        Returns: boolean
      }
      app_profile_has: {
        Args: {
          outlet: string
          profile: string
          required: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      app_role_includes: {
        Args: {
          p_held: Database["public"]["Enums"]["app_role"]
          p_required: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      app_username_from_auth_alias: { Args: { input: string }; Returns: string }
      app_username_valid: { Args: { input: string }; Returns: boolean }
      apply_hyperpure_delivery_cutover: { Args: never; Returns: Json }
      assert_payment_method_narrowing_safe: {
        Args: { p_has_aggregator_history: boolean }
        Returns: undefined
      }
      attendance_correct: {
        Args: {
          p_action: string
          p_attendance_id: string
          p_corrected_at?: string
          p_decision_id: string
          p_expected_version: number
          p_manager_accuracy_m?: number
          p_manager_lat?: number
          p_manager_lng?: number
          p_reason: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attendance_current_context: {
        Args: { p_outlet_ids: string[] }
        Returns: {
          business_date: string
          outlet_id: string
          server_at: string
        }[]
      }
      attendance_decide_set: {
        Args: {
          p_action: string
          p_command_id: string
          p_items: Json
          p_manager_accuracy_m?: number
          p_manager_lat?: number
          p_manager_lng?: number
          p_prevent_retry?: boolean
          p_reason?: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }[]
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      attendance_elsewhere: {
        Args: { p_business_date: string; p_outlets: string[] }
        Returns: string[]
      }
      attendance_elsewhere_v2: {
        Args: { p_business_date: string; p_outlets: string[] }
        Returns: string[]
      }
      attendance_record_manual: {
        Args: {
          p_attempt_id: string
          p_attempted_at: string
          p_business_date: string
          p_decision_id: string
          p_outlet_id: string
          p_person_id: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attendance_record_manual_v2: {
        Args: {
          p_attempt_id: string
          p_attempted_at: string
          p_business_date: string
          p_decision_id: string
          p_outlet_id: string
          p_person_id: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attendance_request_fingerprint: {
        Args: { payload: Json }
        Returns: string
      }
      attendance_submit_attempt: {
        Args: {
          p_accuracy_m: number
          p_attempt_id: string
          p_attempted_at: string
          p_business_date: string
          p_expected_version?: number
          p_lat: number
          p_lng: number
          p_outlet_id: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attendance_submit_attempt_v2: {
        Args: {
          p_accuracy_m: number
          p_attempt_id: string
          p_attempted_at: string
          p_business_date: string
          p_expected_version?: number
          p_lat: number
          p_lng: number
          p_outlet_id: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attendance_submit_attempt_v3: {
        Args: {
          p_accuracy_m: number
          p_attempt_id: string
          p_attempted_at: string
          p_business_date: string
          p_expected_version?: number
          p_lat: number
          p_lng: number
          p_outlet_id: string
        }
        Returns: {
          approval_reason: string | null
          approved_at: string | null
          approved_by: string | null
          approved_by_name: string | null
          approver_accuracy_m: number | null
          approver_distance_m: number | null
          approver_lat: number | null
          approver_lng: number | null
          arrival_deadline: string | null
          business_date: string
          check_in_accuracy_m: number | null
          check_in_at: string | null
          check_in_distance_m: number | null
          check_in_entered_by: string | null
          check_in_entered_by_name: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_source: Database["public"]["Enums"]["check_in_source"] | null
          created_at: string
          current_attempt_id: string | null
          id: string
          latest_decision_id: string | null
          outcome_attempt_id: string | null
          outlet_id: string
          person_id: string
          retry_blocked: boolean
          state_version: number
          status: Database["public"]["Enums"]["attendance_status"]
        }
        SetofOptions: {
          from: "*"
          to: "attendance"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      backfill_bill_public_links: { Args: never; Returns: number }
      bill_public_discount_rows: { Args: { p_bill_id: string }; Returns: Json }
      bill_public_link_token: { Args: never; Returns: string }
      bill_public_points: { Args: { p_bill_id: string }; Returns: Json }
      bill_public_receipt: {
        Args: {
          p_client_address?: string
          p_token: string
          p_user_agent?: string
        }
        Returns: Json
      }
      bill_public_receipt_v2: {
        Args: {
          p_client_address?: string
          p_token: string
          p_user_agent?: string
        }
        Returns: Json
      }
      bill_receipt_claim: {
        Args: { p_limit?: number }
        Returns: {
          balance: number
          bill_id: string
          earned: number
          mobile: string
          token: string
        }[]
      }
      bill_receipt_configure: {
        Args: { p_enabled: boolean; p_url?: string; p_worker_secret?: string }
        Returns: undefined
      }
      bill_receipt_finish: {
        Args: {
          p_bill: string
          p_failure_code?: string
          p_request_id?: string
          p_state: string
        }
        Returns: undefined
      }
      bill_receipt_recover: { Args: never; Returns: undefined }
      bill_receipt_report: {
        Args: { p_bill: string; p_request_id: string; p_state: string }
        Returns: boolean
      }
      bill_receipt_wake: { Args: never; Returns: undefined }
      bill_tax_invoice: { Args: { p_bill_id: string }; Returns: Json }
      billing_begin_command: {
        Args: {
          p_actor_id: string
          p_command_id: string
          p_created_at: string
          p_device_id: string
          p_outlet_id: string
          p_payload_hash: string
          p_schema_version: number
          p_shift_id: string
          p_type: string
        }
        Returns: Json
      }
      billing_canonical_json: { Args: { p_value: Json }; Returns: string }
      billing_content_payload_well_typed: {
        Args: { p_payload: Json }
        Returns: boolean
      }
      billing_day_numbers: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_day_numbers_v2: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_day_readiness: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_day_stats: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_day_stats_v2: {
        Args: { p_business_date: string; p_outlet_id: string; p_scope?: string }
        Returns: Json
      }
      billing_device_context: {
        Args: { p_created_at: string; p_shift_id: string }
        Returns: Json
      }
      billing_dish_payload_ok: { Args: { p: Json }; Returns: boolean }
      billing_edit_window_end: {
        Args: {
          p_paid_at: string
          p_prepared_at: string
          p_settles_an_order: boolean
        }
        Returns: string
      }
      billing_envelope_error: {
        Args: {
          p_command_id: string
          p_created_at: string
          p_extra_keys?: string[]
          p_keys: string[]
          p_payload: Json
          p_payload_hash: string
          p_schema_version: number
          p_v3_keys?: string[]
        }
        Returns: string
      }
      billing_event_device_labels: {
        Args: { p_event_ids: string[]; p_event_kind: string }
        Returns: {
          event_id: string
          label: string
        }[]
      }
      billing_finish_command: {
        Args: {
          p_business_date?: string
          p_command_id: string
          p_payment_business_date?: string
          p_result: Json
        }
        Returns: Json
      }
      billing_history_bills: {
        Args: {
          p_after?: Json
          p_business_date: string
          p_filter?: Json
          p_limit?: number
          p_outlet_id: string
        }
        Returns: Json
      }
      billing_history_bills_v2: {
        Args: {
          p_after?: Json
          p_business_date: string
          p_filter?: Json
          p_limit?: number
          p_outlet_id: string
        }
        Returns: Json
      }
      billing_history_day_extras: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_history_delivery_orders: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      billing_next_order_number: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: number
      }
      billing_payload_has_keys: {
        Args: { p_keys: string[]; p_payload: Json }
        Returns: boolean
      }
      billing_payload_hash: { Args: { p_payload: Json }; Returns: string }
      billing_points_shape_ok: {
        Args: { p_payload: Json; p_schema_version: number }
        Returns: boolean
      }
      billing_validate_discounts: {
        Args: { p_payload: Json }
        Returns: boolean
      }
      billing_validate_lines: {
        Args: { p_lines: Json; p_order_id?: string; p_outlet_id: string }
        Returns: boolean
      }
      billing_validate_payments: {
        Args: { p_payments: Json; p_total: number }
        Returns: boolean
      }
      billing_validate_totals: { Args: { p_payload: Json }; Returns: boolean }
      campaign_audience_count: { Args: { p_audience: Json }; Returns: number }
      campaign_audience_list: {
        Args: { p_audience: Json; p_offset?: number; p_search?: string }
        Returns: {
          customer_id: string
          name: string
          phone_last4: string
        }[]
      }
      campaign_claim_next: {
        Args: { p_batch_no: number; p_campaign_id: string }
        Returns: Json
      }
      campaign_claim_next_test: { Args: never; Returns: Json }
      campaign_finish_notices: { Args: never; Returns: Json }
      campaign_mark_finish_notice: {
        Args: { p_campaign_id: string }
        Returns: boolean
      }
      campaign_outstanding_message_ids: { Args: never; Returns: string[] }
      campaign_reading: { Args: { p_campaign_id: string }; Returns: Json }
      campaign_record_stop: { Args: { p_phone: string }; Returns: boolean }
      campaign_release_stale_claims: { Args: never; Returns: number }
      campaign_report_receipts: {
        Args: { p_receipts: Json }
        Returns: undefined
      }
      campaign_report_result: {
        Args: {
          p_campaign_id: string
          p_customer_id: string
          p_failure_code?: string
          p_message_id?: string
          p_state: Database["public"]["Enums"]["marketing_recipient_state"]
        }
        Returns: boolean
      }
      campaign_report_test_result: {
        Args: {
          p_failure_code?: string
          p_message_id?: string
          p_state: Database["public"]["Enums"]["marketing_recipient_state"]
          p_test_id: string
        }
        Returns: boolean
      }
      campaign_sender_history: { Args: { p_limit?: number }; Returns: Json }
      campaign_sender_tick: {
        Args: {
          p_halt_reason?: string
          p_installation_id?: string
          p_linked_number_last4?: string
          p_status: Database["public"]["Enums"]["marketing_sender_status"]
        }
        Returns: Json
      }
      campaign_test_number_suggestions: { Args: never; Returns: string[] }
      campaigns_overview: { Args: never; Returns: Json }
      cancel_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      cancel_counter_shift_request: {
        Args: { p_device_id: string }
        Returns: string
      }
      cancel_paid_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      change_fixed_cost_amount: {
        Args: {
          p_amount_paise: number
          p_fixed_cost_id: string
          p_from_month: string
        }
        Returns: undefined
      }
      change_gate_apply: {
        Args: {
          p_by: string
          p_enabled: boolean
          p_key: string
          p_reason: string
          p_source: string
        }
        Returns: undefined
      }
      change_gate_force: {
        Args: { p_enabled: boolean; p_key: string; p_reason: string }
        Returns: undefined
      }
      claim_aggregator_code: {
        Args: { p_channel: string }
        Returns: {
          code: string
          request_id: string
        }[]
      }
      clear_menu_item_photo: { Args: { p_item_id: string }; Returns: Json }
      confirm_billing_end_of_day: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      confirm_counter_shift: {
        Args: {
          p_code_hash: string
          p_max_attempts?: number
          p_person_id: string
          p_request_id: string
        }
        Returns: {
          shift_id: string
          status: string
        }[]
      }
      correct_bill_payment: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      counter_kitchen_marks_v2: { Args: never; Returns: Json }
      counter_operations_snapshot: {
        Args: { p_outlet_ids: string[] }
        Returns: {
          bill_count: number
          business_date: string
          cash_total_paise: number
          device_id: string
          drawer_cash_paise: number
          kind: string
          kitchen_category_names: string[]
          kitchen_filter_mode: string
          label: string
          last_reported_unsent: number
          last_seen_at: string
          open_order_count: number
          opened_at: string
          operator_name: string
          outlet_id: string
          read_at: string
          set_up_at: string
          shift_id: string
          upi_total_paise: number
        }[]
      }
      counter_operations_snapshot_v2: {
        Args: { p_outlet_ids: string[] }
        Returns: {
          bill_count: number
          business_date: string
          cash_total_paise: number
          device_id: string
          drawer_cash_paise: number
          kind: string
          kitchen_category_names: string[]
          kitchen_filter_mode: string
          label: string
          last_reported_oldest_unresolved_at: string
          last_reported_unsent: number
          last_seen_at: string
          open_order_count: number
          opened_at: string
          operator_name: string
          outlet_id: string
          read_at: string
          set_up_at: string
          shift_id: string
          upi_total_paise: number
        }[]
      }
      create_billing_order_v2: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      create_billing_order_v3: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      create_fixed_cost: {
        Args: {
          p_category: string
          p_monthly_paise: number
          p_name: string
          p_note: string
          p_outlet_id: string
          p_starts_on: string
        }
        Returns: string
      }
      create_fixed_cost_v2: {
        Args: {
          p_category: string
          p_first_month_paise: number
          p_monthly_paise: number
          p_name: string
          p_note: string
          p_outlet_id: string
          p_starts_on: string
        }
        Returns: string
      }
      create_menu_item_with_category: {
        Args: {
          p_category_name: string
          p_description?: string
          p_is_veg?: boolean
          p_item_name: string
          p_outlet_id: string
          p_price_paise: number
          p_sort_order?: number
        }
        Returns: Json
      }
      customer_create_or_get: {
        Args: { p_name?: string; p_phone: string }
        Returns: {
          gold_eligible: boolean
          id: string
          is_member: boolean
          name: string
          phone: string
          points_balance: number
        }[]
      }
      customer_directory_activity: {
        Args: { p_outlet: string }
        Returns: {
          customer_id: string
          first_seen_at: string
          last_seen_at: string
          spend_30d_paise: number
          visits_30d: number
        }[]
      }
      customer_directory_browse: {
        Args: { p_offset?: number; p_outlet: string; p_query: Json }
        Returns: {
          first_seen_at: string
          id: string
          is_member: boolean
          last_seen_at: string
          last_sent_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          spend_30d_paise: number
          spend_all_paise: number
          spend_in_range_paise: number
          total: number
          visits_30d: number
          visits_all: number
          visits_in_range: number
        }[]
      }
      customer_directory_browse_ids: {
        Args: { p_outlet: string; p_query: Json }
        Returns: string[]
      }
      customer_directory_browse_set: {
        Args: { p_outlet: string; p_query: Json }
        Returns: {
          first_seen_at: string
          id: string
          is_member: boolean
          last_seen_at: string
          last_sent_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          seq: number
          spend_30d_paise: number
          spend_all_paise: number
          spend_in_range_paise: number
          visits_30d: number
          visits_all: number
          visits_in_range: number
        }[]
      }
      customer_directory_card: {
        Args: { p_customer: string; p_outlet: string }
        Returns: {
          customer_since: string
          editable: boolean
          granted_by_name: string
          granted_via: string
          id: string
          last_seen_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          scope: string
          spend_30d_paise: number
          visits_30d: number
        }[]
      }
      customer_directory_may_edit: {
        Args: { p_customer: string; p_outlets: string[] }
        Returns: boolean
      }
      customer_directory_opened: {
        Args: { p_customer: string; p_outlet: string; p_range: Json }
        Returns: {
          bill_days: Json
          editable: boolean
          favourites: Json
          granted_by_name: string
          granted_via: string
          rank_average: number
          rank_of: number
          rank_spent: number
          rank_visits: number
        }[]
      }
      customer_directory_range: {
        Args: { p_outlet: string; p_range: Json }
        Returns: {
          range_from: string
          range_to: string
        }[]
      }
      customer_directory_reach: {
        Args: { p_outlet: string }
        Returns: {
          customer_id: string
        }[]
      }
      customer_directory_require_outlet: {
        Args: { p_outlet: string }
        Returns: undefined
      }
      customer_directory_require_reach: {
        Args: { p_customer: string; p_outlet: string }
        Returns: undefined
      }
      customer_directory_spell: {
        Args: { p_customer: string; p_outlet: string }
        Returns: {
          counter_device_id: string | null
          customer_id: string
          expires_at: string
          granted_at: string
          granted_by: string
          granted_via: Database["public"]["Enums"]["gold_grant_route"]
          id: string
          outlet_id: string
          reason: string | null
          revoked_at: string | null
          revoked_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "customer_memberships"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      customer_gold_eligible: {
        Args: { p_customer: string; p_outlet: string }
        Returns: boolean
      }
      customer_gold_grant_at_counter: {
        Args: { p_customer: string }
        Returns: {
          gold_eligible: boolean
          id: string
          is_member: boolean
          name: string
          phone: string
          points_balance: number
        }[]
      }
      customer_gold_spell_at: {
        Args: { p_at: string; p_customer: string; p_outlet: string }
        Returns: string
      }
      customer_is_member: {
        Args: { p_customer: string; p_outlet: string }
        Returns: boolean
      }
      customer_lookup_by_phone: {
        Args: { p_phone: string }
        Returns: {
          gold_eligible: boolean
          id: string
          is_member: boolean
          name: string
          phone: string
          points_balance: number
        }[]
      }
      customer_lookup_exceeded: {
        Args: {
          p_caller: string
          p_global?: number
          p_per_caller?: number
          p_window?: string
        }
        Returns: boolean
      }
      customer_membership_grant: {
        Args: { p_customer: string; p_outlet: string }
        Returns: {
          customer_since: string
          editable: boolean
          granted_by_name: string
          granted_via: string
          id: string
          last_seen_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          scope: string
          spend_30d_paise: number
          visits_30d: number
        }[]
      }
      customer_membership_revoke: {
        Args: { p_customer: string; p_outlet: string }
        Returns: {
          customer_since: string
          editable: boolean
          granted_by_name: string
          granted_via: string
          id: string
          last_seen_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          scope: string
          spend_30d_paise: number
          visits_30d: number
        }[]
      }
      customer_points_balance: {
        Args: { p_customer: string; p_outlet: string }
        Returns: number
      }
      customer_points_for_till: {
        Args: { p_customer: string; p_outlet: string }
        Returns: number
      }
      customer_points_write: {
        Args: {
          p_basis?: number
          p_bill: string
          p_block?: number
          p_customer: string
          p_kind: Database["public"]["Enums"]["points_entry_kind"]
          p_multiplier?: number
          p_outlet: string
          p_per_block?: number
          p_points: number
        }
        Returns: undefined
      }
      customer_rename: {
        Args: { p_customer: string; p_name: string; p_outlet: string }
        Returns: {
          customer_since: string
          editable: boolean
          granted_by_name: string
          granted_via: string
          id: string
          last_seen_at: string
          member_since: string
          member_until: string
          name: string
          phone: string
          points_balance: number
          scope: string
          spend_30d_paise: number
          visits_30d: number
        }[]
      }
      customer_resolve_for_sale: {
        Args: { p_name?: string; p_phone: string }
        Returns: string
      }
      customer_suggest_at_outlet: {
        Args: { p_partial: string }
        Returns: {
          gold_eligible: boolean
          id: string
          is_member: boolean
          name: string
          other_matches: number
          phone: string
          points_balance: number
        }[]
      }
      customer_tier_at: {
        Args: { p_at: string; p_customer: string; p_outlet: string }
        Returns: Database["public"]["Enums"]["customer_tier"]
      }
      delivery_order_content_ok: { Args: { p: Json }; Returns: boolean }
      derive_dish_preparation: {
        Args: { p_at: string; p_order: string }
        Returns: undefined
      }
      derive_dish_preparation_v2: {
        Args: { p_at: string; p_order_id: string }
        Returns: undefined
      }
      discount_presets_valid: { Args: { p_presets: Json }; Returns: boolean }
      dish_line_locked: { Args: { p_line: string }; Returns: boolean }
      dish_line_locked_v2: { Args: { p_line_id: string }; Returns: boolean }
      dish_lines_v2: { Args: { p_order_id: string }; Returns: Json }
      dish_ready_quantity: { Args: { p_line: string }; Returns: number }
      dish_ticks_from_preparation_v2: {
        Args: {
          p_actor: string
          p_order: Database["public"]["Tables"]["orders"]["Row"]
          p_shift_id: string
        }
        Returns: undefined
      }
      drawer_cash_expenses_by_day: {
        Args: { p_from: string; p_outlet_id: string; p_to: string }
        Returns: {
          business_date: string
          paise: number
          rows: number
        }[]
      }
      drawer_cash_expenses_paise: {
        Args: { p_from: string; p_outlet_id: string; p_to: string }
        Returns: number
      }
      drawer_cash_out_paise: {
        Args: {
          p_exclude_observation?: string
          p_from: string
          p_outlet_id: string
          p_to: string
        }
        Returns: number
      }
      drawer_cash_receipts_by_day: {
        Args: { p_from: string; p_outlet_id: string; p_to: string }
        Returns: {
          bills: number
          business_date: string
          paise: number
        }[]
      }
      drawer_cash_receipts_paise: {
        Args: { p_from: string; p_outlet_id: string; p_to: string }
        Returns: number
      }
      drawer_earliest_activity: {
        Args: { p_outlet_id: string }
        Returns: string
      }
      drawer_recent_cash_bills: {
        Args: { p_late_after: string; p_outlet_id: string }
        Returns: Json
      }
      edit_account_assignment_set: {
        Args: {
          p_account_email: string
          p_activation_code_hash: string
          p_actor_id: string
          p_assignments: Json
          p_expected_fingerprint: string
          p_full_name: string
          p_issued_by: string
          p_phone: string
          p_profile_id: string
          p_role_title: string
          p_valid_for: string
        }
        Returns: {
          assignments: Json
          invite_expires_at: string
          invite_id: string
          profile_id: string
          state_fingerprint: string
        }[]
      }
      edit_counter_device: {
        Args: {
          p_device_id: string
          p_edited_by: string
          p_kind?: string
          p_label: string
          p_outlet_id: string
        }
        Returns: string
      }
      edit_drawer_observation: {
        Args: {
          p_counted_at?: string
          p_counted_total_paise: number
          p_note?: string
          p_observation_id: string
        }
        Returns: {
          away_reason: string | null
          corrected_by: string | null
          counted_at: string
          counted_total_paise: number
          created_at: string
          difference_paise: number | null
          expected_paise: number | null
          id: string
          is_anchor: boolean
          is_approximate: boolean
          is_legacy_imprecise: boolean
          note: string | null
          opening_paise: number | null
          outlet_id: string
          recorded_accuracy_m: number | null
          recorded_at: string
          recorded_by: string
          recorded_distance_m: number | null
          recorded_lat: number | null
          recorded_lng: number | null
          recorded_on_site: boolean
          tolerance_minutes: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "drawer_observations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      end_assignment_with_invite: {
        Args: {
          p_assignment_id: string
          p_code_hash: string
          p_issued_by: string
          p_valid_for: string
        }
        Returns: {
          assignment_id: string
          invite_expires_at: string
          invite_id: string
          person_id: string
        }[]
      }
      end_counter_shift: {
        Args: { p_person_id: string; p_shift_id: string }
        Returns: string
      }
      expense_category_reserved_owner: {
        Args: { p_category: string }
        Returns: string
      }
      expense_people: {
        Args: never
        Returns: {
          full_name: string
          id: string
        }[]
      }
      expense_people_v2: {
        Args: never
        Returns: {
          full_name: string
          id: string
        }[]
      }
      finish_paid_orders_at_day_change: {
        Args: { p_now?: string }
        Returns: number
      }
      fixed_cost_already_paid_in: {
        Args: { p_fixed_cost_id: string; p_month: string }
        Returns: number
      }
      fixed_cost_is_prorated: {
        Args: { p_fixed_cost_id: string; p_month: string }
        Returns: boolean
      }
      fixed_cost_month_cost: {
        Args: { p_fixed_cost_id: string; p_month: string }
        Returns: number
      }
      fixed_cost_months: {
        Args: { p_fixed_cost_id: string; p_through: string }
        Returns: {
          cost_paise: number
          cumulative_paise: number
          month: string
        }[]
      }
      fixed_cost_paid_paise: {
        Args: { p_fixed_cost_id: string; p_on_or_before: string }
        Returns: number
      }
      fixed_costs_assert_outlet: {
        Args: { p_outlet_id: string }
        Returns: undefined
      }
      fixed_costs_list: { Args: { p_outlet_id: string }; Returns: Json }
      fixed_costs_today: { Args: { p_outlet_id: string }; Returns: string }
      fixed_costs_unpaid: { Args: never; Returns: Json }
      fold_expense_category: { Args: { p_value: string }; Returns: string }
      forget_aggregator_session: {
        Args: { p_channel: string }
        Returns: undefined
      }
      free_menu_slug: {
        Args: { p_code: string; p_name: string; p_outlet: string }
        Returns: string
      }
      grant_assignment_with_invite: {
        Args: {
          p_account_email: string
          p_code_hash: string
          p_issued_by: string
          p_outlet_id: string
          p_person_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_valid_for: string
        }
        Returns: {
          assignment_id: string
          invite_expires_at: string
          invite_id: string
        }[]
      }
      gst_included_split: {
        Args: { p_rate_bp: number; p_total_paise: number }
        Returns: {
          cgst_paise: number
          sgst_paise: number
          tax_paise: number
          taxable_paise: number
        }[]
      }
      hand_over_delivery_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      ingest_aggregator_cycle: {
        Args: { p_payload: Json; p_permitted_outlets: string[] }
        Returns: Json
      }
      ingest_supply_statement: {
        Args: { p_payload: Json; p_permitted_outlets: string[] }
        Returns: Json
      }
      invite_attempts_exceeded: {
        Args: {
          p_global?: number
          p_ip_hash: string
          p_per_ip?: number
          p_window?: string
        }
        Returns: boolean
      }
      invite_failure_pressure: { Args: { p_window?: string }; Returns: number }
      issue_account_invite:
        | {
            Args: {
              p_code_hash: string
              p_issued_by: string
              p_profile_id: string
              p_valid_for: string
            }
            Returns: string
          }
        | {
            Args: {
              p_code_hash: string
              p_issued_by: string
              p_profile_id: string
              p_purpose: Database["public"]["Enums"]["account_invite_purpose"]
              p_valid_for: string
            }
            Returns: string
          }
      issue_counter_device_setup_code: {
        Args: {
          p_code_hash: string
          p_issued_by: string
          p_kind?: string
          p_label: string
          p_outlet_id: string
          p_valid_for: string
        }
        Returns: {
          code_id: string
          status: string
        }[]
      }
      kitchen_acknowledge_v2: {
        Args: {
          p_id: string
          p_kind: string
          p_order_id: string
          p_order_version: string
        }
        Returns: Json
      }
      kitchen_board_v2: { Args: never; Returns: Json }
      kitchen_board_v3: { Args: never; Returns: Json }
      kitchen_done_lines: { Args: { p_ready: string }; Returns: Json }
      kitchen_filter_lines: {
        Args: { p_category_ids: string[]; p_lines: Json; p_mode: string }
        Returns: Json
      }
      kitchen_line_visible: {
        Args: { p_category: string; p_category_ids: string[]; p_mode: string }
        Returns: boolean
      }
      kitchen_order_version: {
        Args: { p_order: Database["public"]["Tables"]["orders"]["Row"] }
        Returns: string
      }
      kitchen_owed_lines: {
        Args: { p_lines: Json; p_ready?: boolean }
        Returns: Json
      }
      kitchen_owed_snapshot_v2: {
        Args: { p_dish_lines: Json; p_snapshot: Json }
        Returns: Json
      }
      kitchen_owed_v2: {
        Args: { p_category_ids: string[]; p_dish_lines: Json; p_mode: string }
        Returns: Json
      }
      kitchen_ready: {
        Args: { p_id: string; p_lines: Json; p_order_id: string }
        Returns: Json
      }
      kitchen_ready_undo: {
        Args: { p_id: string; p_ready_id: string }
        Returns: Json
      }
      kitchen_ready_undo_v2: {
        Args: { p_id: string; p_ready_id: string }
        Returns: Json
      }
      kitchen_ready_v2: {
        Args: { p_id: string; p_lines: Json; p_order_id: string }
        Returns: Json
      }
      kitchen_receipts_v2: {
        Args: { p_device_id: string; p_dish_lines: Json; p_order_id: string }
        Returns: {
          at: string
          lines: Json
          ready_id: string
          ticket: number
        }[]
      }
      kitchen_same_lines_v2: {
        Args: { p_left: Json; p_right: Json }
        Returns: boolean
      }
      kitchen_ticket: {
        Args: { p_device: string; p_order: string }
        Returns: Json
      }
      kitchen_ticket_v2: {
        Args: {
          p_device: Database["public"]["Tables"]["counter_devices"]["Row"]
          p_dish_lines: Json
          p_order: Database["public"]["Tables"]["orders"]["Row"]
        }
        Returns: Json
      }
      kitchen_visible_lines: {
        Args: { p_category_ids: string[]; p_mode: string; p_order_id: string }
        Returns: Json
      }
      kitchen_visible_lines_v2: {
        Args: { p_category_ids: string[]; p_mode: string; p_order_id: string }
        Returns: Json
      }
      ledger_assert_reach: { Args: { p_outlet_id: string }; Returns: undefined }
      ledger_day_takings: {
        Args: { p_business_date: string; p_outlet_id: string }
        Returns: Json
      }
      ledger_drawer_balance_at: {
        Args: { p_at: string; p_outlet_id: string }
        Returns: number
      }
      ledger_month_inputs: {
        Args: { p_month: string; p_outlet_id: string }
        Returns: Json
      }
      log_tablet_minute: { Args: never; Returns: undefined }
      manager_cancel_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      manager_kitchen_marks_v2: { Args: { p_outlet_id: string }; Returns: Json }
      mark_account_as_left: {
        Args: {
          p_actor_id: string
          p_expected_fingerprint: string
          p_profile_id: string
        }
        Returns: {
          assignments: Json
          profile_id: string
          state_fingerprint: string
        }[]
      }
      mark_account_as_left_v2: {
        Args: {
          p_actor_id: string
          p_expected_fingerprint: string
          p_profile_id: string
        }
        Returns: {
          left_on: string
          profile_id: string
          state_fingerprint: string
        }[]
      }
      marketing_audience: {
        Args: { p_audience: Json; p_picked: boolean; p_search: string }
        Returns: {
          customer_id: string
          name: string
          phone_last4: string
          seq: number
        }[]
      }
      marketing_audience_whole: {
        Args: { p_max: number; p_value: Json }
        Returns: number
      }
      marketing_campaign_counts: {
        Args: { p_batch_no: number; p_campaign_id: string }
        Returns: Json
      }
      marketing_campaign_summary: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      marketing_next_waiting_batch: {
        Args: never
        Returns: {
          batch_no: number
          campaign_id: string
          campaign_name: string
          recipients: number
        }[]
      }
      marketing_queue_tests: {
        Args: {
          p_body: string
          p_campaign_id: string
          p_image_path: string
          p_phones: string[]
        }
        Returns: number
      }
      marketing_sender_reading: { Args: never; Returns: Json }
      marketing_settle_finished: { Args: never; Returns: undefined }
      marketing_stopped_add: {
        Args: { p_phone: string }
        Returns: {
          campaign_name: string
          customer_id: string
          name: string
          phone_last4: string
          recorded_by_name: string
          source: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at: string
        }[]
      }
      marketing_stopped_list: {
        Args: never
        Returns: {
          campaign_name: string
          customer_id: string
          name: string
          phone_last4: string
          recorded_by_name: string
          source: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at: string
        }[]
      }
      marketing_stopped_remove: {
        Args: { p_customer_id: string }
        Returns: undefined
      }
      marketing_stopped_rows: {
        Args: { p_customer_id: string }
        Returns: {
          campaign_name: string
          customer_id: string
          name: string
          phone_last4: string
          recorded_by_name: string
          source: Database["public"]["Enums"]["marketing_stop_source"]
          stopped_at: string
        }[]
      }
      marketing_test_phone: { Args: { p_input: string }; Returns: string }
      marketing_window_at: {
        Args: { p_at: string; p_end: string; p_start: string }
        Returns: {
          is_open: boolean
          opens_at: string
        }[]
      }
      may_reach_menu_photo: { Args: { object_name: string }; Returns: boolean }
      may_reach_operator_statement: {
        Args: { object_name: string }
        Returns: boolean
      }
      menu_discount_within_cheapest_item: {
        Args: { p_discount_id: string }
        Returns: undefined
      }
      menu_photo_crop_ok: { Args: { crop: Json }; Returns: boolean }
      menu_photo_item_for_change: {
        Args: { p_item_id: string }
        Returns: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_available: boolean
          is_veg: boolean
          name: string
          outlet_id: string
          price_paise: number
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "menu_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      menu_photo_outlet: { Args: { object_name: string }; Returns: string }
      menu_photo_previous: {
        Args: { p_row: Database["public"]["Tables"]["menu_item_photos"]["Row"] }
        Returns: Json
      }
      menu_slug_from: { Args: { p_text: string }; Returns: string }
      merge_expense_category: {
        Args: { p_from: string; p_into: string }
        Returns: {
          expense_rows_moved: number
          ledger_rows_moved: number
        }[]
      }
      move_expense_category_choice: {
        Args: { p_direction: string; p_id: string }
        Returns: undefined
      }
      normalize_expense_category: { Args: { p_value: string }; Returns: string }
      normalize_indian_phone: { Args: { p_input: string }; Returns: string }
      operator_statement_outlet: {
        Args: { object_name: string }
        Returns: string
      }
      outlet_reference_counts: {
        Args: { p_outlet: string }
        Returns: {
          row_count: number
          table_name: string
        }[]
      }
      overview_assert_outlet: {
        Args: { p_outlet_id: string }
        Returns: undefined
      }
      overview_drawer: { Args: { p_outlet_id: string }; Returns: Json }
      overview_month: { Args: { p_outlet_id: string }; Returns: Json }
      overview_today: { Args: { p_outlet_id: string }; Returns: Json }
      overview_today_v2: { Args: { p_outlet_id: string }; Returns: Json }
      overview_today_v3: { Args: { p_outlet_id: string }; Returns: Json }
      pause_campaign: {
        Args: { p_campaign_id: string; p_reason?: string }
        Returns: undefined
      }
      pay_billing_now: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      pay_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      prepare_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      prepare_order_lines: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      prepare_order_lines_v2: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      preview_account_invite: {
        Args: { p_code_hash: string; p_ip_hash?: string }
        Returns: {
          status: string
          username: string
        }[]
      }
      prove_counter_device_session: { Args: never; Returns: string }
      provision_account_with_invite: {
        Args: {
          p_account_email: string
          p_code_hash: string
          p_full_name: string
          p_issued_by: string
          p_outlet_ids: string[]
          p_phone: string
          p_profile_id: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_role_title: string
          p_started_on: string
          p_valid_for: string
        }
        Returns: {
          invite_expires_at: string
          invite_id: string
          profile_id: string
        }[]
      }
      public_menu: { Args: { p_slug: string }; Returns: Json }
      public_menu_photo: {
        Args: { p_key: string; p_slug: string }
        Returns: Json
      }
      public_menu_v2: { Args: { p_slug: string }; Returns: Json }
      read_aggregator_login_identifier: {
        Args: { p_channel: string }
        Returns: string
      }
      read_aggregator_session: { Args: { p_channel: string }; Returns: string }
      read_menu_highlights: { Args: { p_outlet_id: string }; Returns: Json }
      record_aggregator_sync_run: {
        Args: {
          p_channel: string
          p_detail: string
          p_outcome: string
          p_outlet_id: string
          p_reads_per_day?: number
          p_rehearsal?: boolean
          p_started_at: string
          p_started_by?: string
          p_summary?: Json
        }
        Returns: string
      }
      record_customer_lookup: {
        Args: { p_caller: string; p_window?: string }
        Returns: undefined
      }
      record_drawer_cash_out: {
        Args: {
          p_accuracy_m?: number
          p_amount_paise: number
          p_away_reason?: string
          p_kind?: string
          p_lat?: number
          p_lng?: number
          p_occurred_at?: string
          p_outlet_id: string
          p_reason?: string
        }
        Returns: {
          amount_paise: number
          away_reason: string | null
          created_at: string
          id: string
          kind: string
          observation_id: string | null
          occurred_at: string
          outlet_id: string
          reason: string | null
          recorded_accuracy_m: number | null
          recorded_by: string
          recorded_distance_m: number | null
          recorded_lat: number | null
          recorded_lng: number | null
          recorded_on_site: boolean
        }
        SetofOptions: {
          from: "*"
          to: "drawer_cash_out"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_drawer_observation: {
        Args: {
          p_accuracy_m?: number
          p_away_reason?: string
          p_cash_out_kind?: string
          p_cash_out_paise?: number
          p_cash_out_reason?: string
          p_certain?: boolean
          p_counted_at: string
          p_counted_total_paise: number
          p_lat?: number
          p_lng?: number
          p_note?: string
          p_outlet_id: string
          p_tolerance_minutes?: number
        }
        Returns: {
          away_reason: string | null
          corrected_by: string | null
          counted_at: string
          counted_total_paise: number
          created_at: string
          difference_paise: number | null
          expected_paise: number | null
          id: string
          is_anchor: boolean
          is_approximate: boolean
          is_legacy_imprecise: boolean
          note: string | null
          opening_paise: number | null
          outlet_id: string
          recorded_accuracy_m: number | null
          recorded_at: string
          recorded_by: string
          recorded_distance_m: number | null
          recorded_lat: number | null
          recorded_lng: number | null
          recorded_on_site: boolean
          tolerance_minutes: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "drawer_observations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_fixed_cost_payment: {
        Args: {
          p_amount_paise: number
          p_choice?: string
          p_counts_in: string
          p_fixed_cost_id: string
          p_id: string
          p_is_cash: boolean
          p_note?: string
          p_paid_on: string
        }
        Returns: string
      }
      record_invite_failure: {
        Args: { p_ip_hash: string; p_window?: string }
        Returns: undefined
      }
      record_paper_bill: {
        Args: { p_bill_id: string; p_outlet_id: string; p_payload: Json }
        Returns: Json
      }
      redeem_account_invite: {
        Args: { p_code_hash: string; p_ip_hash?: string; p_username: string }
        Returns: {
          status: string
          user_id: string
        }[]
      }
      redeem_counter_device_setup_code: {
        Args: {
          p_code_hash: string
          p_device_id: string
          p_max_attempts?: number
        }
        Returns: {
          device_id: string
          outlet_id: string
          status: string
        }[]
      }
      rehearse_aggregator_cycle: {
        Args: { p_payload: Json; p_permitted_outlets: string[] }
        Returns: Json
      }
      reissue_bill_public_link: { Args: { p_bill_id: string }; Returns: string }
      reject_counter_shift_request: {
        Args: { p_person_id: string; p_request_id: string }
        Returns: string
      }
      release_campaign_batch: {
        Args: { p_batch_no: number; p_campaign_id: string }
        Returns: boolean
      }
      remove_counter_device: {
        Args: { p_device_id: string; p_removed_by: string }
        Returns: string
      }
      remove_expense_category_choice: {
        Args: { p_id: string }
        Returns: undefined
      }
      remove_menu_item: { Args: { p_item_id: string }; Returns: undefined }
      rename_counter_device: {
        Args: { p_device_id: string; p_label: string; p_renamed_by: string }
        Returns: string
      }
      rename_expense_category: {
        Args: { p_from: string; p_rewrite_history: boolean; p_to: string }
        Returns: {
          expense_rows_moved: number
          ledger_rows_moved: number
        }[]
      }
      reorder_menu_items: {
        Args: { p_category_id: string; p_item_ids: string[] }
        Returns: undefined
      }
      report_counter_device_state:
        | {
            Args: { p_oldest_unresolved_at: string; p_unresolved: number }
            Returns: string
          }
        | { Args: { p_unsent: number }; Returns: string }
      report_device_health: {
        Args: {
          p_booted_gates: string[]
          p_build: string
          p_failed: number
          p_requests: number
          p_slowest_ms: number
          p_window_seconds: number
        }
        Returns: undefined
      }
      report_device_health_v2: {
        Args: {
          p_booted_gates: string[]
          p_build: string
          p_failed: number
          p_requests: number
          p_slowest_ms: number
          p_window_seconds: number
        }
        Returns: Json
      }
      request_counter_shift: {
        Args: {
          p_code_hash: string
          p_device_id: string
          p_username: string
          p_valid_for: string
        }
        Returns: {
          expires_at: string
          request_id: string
          status: string
        }[]
      }
      resolve_email_sign_in: {
        Args: {
          p_email: string
          p_global?: number
          p_ip_hash: string
          p_per_email?: number
          p_per_ip?: number
          p_window?: string
        }
        Returns: string
      }
      resume_campaign: { Args: { p_campaign_id: string }; Returns: undefined }
      retire_expense_category: { Args: { p_name: string }; Returns: undefined }
      retire_menu_item: { Args: { p_item_id: string }; Returns: undefined }
      revenue_compared_windows: {
        Args: {
          p_align: string
          p_cut: string
          p_from: string
          p_outlet_id: string
          p_periods: number
          p_to: string
        }
        Returns: {
          cut_at: string
          period: number
          w_first: string
          w_last: string
        }[]
      }
      revenue_figures: {
        Args: {
          p_count_last_delivery?: boolean
          p_cut_at?: string
          p_from: string
          p_outlet_id: string
          p_through: string
        }
        Returns: Json
      }
      revenue_month_window: {
        Args: {
          p_back: number
          p_from: string
          p_in_progress: boolean
          p_to: string
        }
        Returns: {
          clamped: boolean
          first_date: string
          last_date: string
        }[]
      }
      review_billing_attribution: {
        Args: {
          p_bill_id: string
          p_outcome: string
          p_reason?: string
          p_resolved_operator_id?: string
        }
        Returns: {
          bill_id: string
          id: string
          original_operator_id: string
          outcome: string
          outlet_id: string
          reason: string | null
          resolved_operator_id: string | null
          reviewed_at: string
          reviewed_by: string
        }
        SetofOptions: {
          from: "*"
          to: "billing_attribution_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_billing_attribution_v2: {
        Args: {
          p_bill_id: string
          p_outcome: string
          p_reason?: string
          p_resolved_operator_id?: string
        }
        Returns: {
          bill_id: string
          id: string
          original_operator_id: string
          outcome: string
          outlet_id: string
          reason: string | null
          resolved_operator_id: string | null
          reviewed_at: string
          reviewed_by: string
        }
        SetofOptions: {
          from: "*"
          to: "billing_attribution_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revise_billing_order_v2: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      revise_billing_order_v3: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      revoke_bill_public_link: {
        Args: { p_bill_id: string }
        Returns: undefined
      }
      sales_analytics_series_v2: {
        Args: {
          p_category?: string
          p_cut?: string
          p_from: string
          p_item?: string
          p_outlet_id: string
          p_periods?: number
          p_to: string
        }
        Returns: Json
      }
      sales_analytics_series_v3: {
        Args: {
          p_category?: string
          p_cut?: string
          p_from: string
          p_item?: string
          p_outlet_id: string
          p_periods?: number
          p_scope?: string
          p_to: string
        }
        Returns: Json
      }
      sales_analytics_v2: {
        Args: {
          p_align?: string
          p_cut?: string
          p_from: string
          p_outlet_id: string
          p_periods?: number
          p_to: string
          p_view?: string
        }
        Returns: Json
      }
      sales_analytics_v3: {
        Args: {
          p_align?: string
          p_cut?: string
          p_from: string
          p_outlet_id: string
          p_periods?: number
          p_scope?: string
          p_to: string
          p_view?: string
        }
        Returns: Json
      }
      save_aggregator_session: {
        Args: { p_channel: string; p_expires_at: string; p_session: string }
        Returns: undefined
      }
      save_campaign_draft: {
        Args: {
          p_audience: Json
          p_body: string
          p_campaign_id: string
          p_name: string
        }
        Returns: undefined
      }
      save_expense_category_choice: {
        Args: {
          p_asks_note: boolean
          p_id: string
          p_managers_only: boolean
          p_name: string
        }
        Returns: string
      }
      schedule_campaign: { Args: { p_campaign_id: string }; Returns: undefined }
      send_campaign_test: { Args: { p_campaign_id: string }; Returns: number }
      set_aggregator_login_identifier: {
        Args: { p_channel: string; p_identifier: string }
        Returns: undefined
      }
      set_campaign_image: {
        Args: { p_campaign_id: string; p_image_path: string }
        Returns: undefined
      }
      set_campaign_test_numbers: {
        Args: { p_campaign_id: string; p_phones: string[] }
        Returns: string[]
      }
      set_change_gate: {
        Args: { p_enabled: boolean; p_key: string; p_reason: string }
        Returns: undefined
      }
      set_kitchen_filter: {
        Args: { p_category_ids: string[]; p_mode: string; p_sort?: string }
        Returns: string
      }
      set_menu_highlights: {
        Args: { p_item_ids: string[]; p_outlet_id: string; p_title: string }
        Returns: Json
      }
      set_menu_item_photo: {
        Args: {
          p_aspect: string
          p_format: string
          p_item_id: string
          p_key: string
          p_large_crop: Json
          p_source_format: string
          p_source_key: string
          p_thumb_crop: Json
        }
        Returns: Json
      }
      set_outlet_attendance_rules: {
        Args: {
          p_blocks_away: boolean
          p_needs_manager: boolean
          p_outlet: string
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "outlets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_outlet_loyalty_settings: {
        Args: {
          p_gold_counter_grant: boolean
          p_gold_duration_months: number
          p_gold_earn_multiplier_x100: number
          p_gold_enabled: boolean
          p_gold_threshold_paise: number
          p_outlet: string
          p_points_earn_block_paise: number
          p_points_earn_per_block: number
          p_points_enabled: boolean
          p_points_gold_use_cap_bp: number
          p_points_use_cap_bp: number
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "outlets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_outlet_review_ask: {
        Args: {
          p_enabled: boolean
          p_outlet: string
          p_percent: number
          p_popup: boolean
          p_url: string
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "outlets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_outlet_service_settings: {
        Args: {
          p_collect_customer_details?: boolean
          p_dine_in_offered: boolean
          p_outlet: string
          p_packaging_free_for_gold: boolean
          p_packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          p_packaging_price_paise: number
          p_table_numbers: boolean
          p_takeaway_offered: boolean
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "outlets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_outlet_service_settings_v2: {
        Args: {
          p_collect_customer_details?: boolean
          p_delivery_offered?: boolean
          p_dine_in_offered: boolean
          p_outlet: string
          p_packaging_free_for_gold: boolean
          p_packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          p_packaging_price_paise: number
          p_table_numbers: boolean
          p_takeaway_offered: boolean
        }
        Returns: {
          address_line1: string | null
          address_line2: string | null
          arrival_deadline: string
          attendance_blocks_away: boolean
          attendance_needs_manager: boolean
          business_day_cutover: string
          city: string | null
          code: string
          collect_customer_details: boolean
          created_at: string
          delivery_offered: boolean
          dine_in_offered: boolean
          discount_presets: Json
          district: string | null
          geofence_radius_m: number
          gold_counter_grant: boolean
          gold_duration_months: number
          gold_earn_multiplier_x100: number
          gold_enabled: boolean
          gold_threshold_paise: number | null
          hyperpure_delivery: boolean
          id: string
          is_active: boolean
          latitude: number | null
          location_accuracy_m: number | null
          location_captured_at: string | null
          location_label: string
          longitude: number | null
          menu_slug: string
          name: string
          packaging_free_for_gold: boolean
          packaging_mode: Database["public"]["Enums"]["packaging_mode"]
          packaging_price_paise: number | null
          phone: string | null
          pincode: string | null
          points_earn_block_paise: number | null
          points_earn_per_block: number | null
          points_enabled: boolean
          points_gold_use_cap_bp: number | null
          points_use_cap_bp: number | null
          review_ask_enabled: boolean
          review_ask_percent: number
          review_ask_popup: boolean
          review_ask_url: string | null
          table_numbers: boolean
          takeaway_offered: boolean
          zomato_res_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "outlets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_super_admin_account_email: {
        Args: { p_email: string; p_profile_id: string }
        Returns: undefined
      }
      settle_fixed_cost_month: {
        Args: {
          p_amount_paise: number
          p_fixed_cost_id: string
          p_month: string
        }
        Returns: undefined
      }
      stop_campaign: { Args: { p_campaign_id: string }; Returns: undefined }
      stop_fixed_cost: {
        Args: {
          p_clear_ahead: boolean
          p_fixed_cost_id: string
          p_stops_on: string
        }
        Returns: undefined
      }
      stop_fixed_cost_v2: {
        Args: {
          p_final_paise: number
          p_fixed_cost_id: string
          p_is_cash?: boolean
          p_payment_id?: string
          p_stops_on: string
        }
        Returns: undefined
      }
      stop_fixed_cost_v3: {
        Args: {
          p_final_paise: number
          p_fixed_cost_id: string
          p_is_cash?: boolean
          p_payment_id?: string
          p_stops_on: string
        }
        Returns: undefined
      }
      take_back_delivery_handover: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      undo_fixed_cost_payment: {
        Args: { p_fixed_cost_id: string; p_payment_id: string }
        Returns: undefined
      }
      unpay_billing_order: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
      unstop_fixed_cost: {
        Args: { p_fixed_cost_id: string }
        Returns: undefined
      }
      update_fixed_cost: {
        Args: {
          p_category: string
          p_fixed_cost_id: string
          p_name: string
          p_note: string
          p_starts_on: string
        }
        Returns: undefined
      }
      update_fixed_cost_v2: {
        Args: {
          p_category: string
          p_first_month_paise: number
          p_fixed_cost_id: string
          p_name: string
          p_note: string
          p_starts_on: string
        }
        Returns: undefined
      }
      update_marketing_sender_settings: {
        Args: {
          p_batch_size: number
          p_max_gap_seconds: number
          p_min_gap_seconds: number
          p_window_end: string
          p_window_start: string
        }
        Returns: undefined
      }
      update_menu_item_with_category: {
        Args: {
          p_category_name: string
          p_description?: string
          p_is_veg: boolean
          p_item_id: string
          p_item_name: string
          p_price_paise: number
        }
        Returns: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_available: boolean
          is_veg: boolean
          name: string
          outlet_id: string
          price_paise: number
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "menu_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      username_rollout_ready: { Args: never; Returns: boolean }
      verify_ledger_day: {
        Args: { p_business_date: string; p_note?: string; p_outlet_id: string }
        Returns: {
          business_date: string
          id: string
          note: string | null
          outlet_id: string
          verified_at: string
          verified_by: string
        }
        SetofOptions: {
          from: "*"
          to: "ledger_day_verifications"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      void_billing_bill: {
        Args: {
          p_command_id?: string
          p_created_at?: string
          p_payload?: Json
          p_payload_hash?: string
          p_schema_version?: number
          p_shift_id?: string
        }
        Returns: Json
      }
    }
    Enums: {
      account_invite_purpose: "activation" | "password_reset"
      alert_category:
        | "inventory"
        | "equipment"
        | "cash_mismatch"
        | "employee"
        | "supplier"
        | "other"
      alert_priority: "low" | "normal" | "high" | "urgent"
      alert_status: "open" | "acknowledged" | "resolved" | "closed"
      app_role: "super_admin" | "franchise_admin" | "biller" | "employee"
      attendance_decision_kind:
        | "approve"
        | "deny"
        | "correct_present"
        | "correct_absent"
        | "allow_retry"
        | "absent_allow_retry"
        | "manual_present"
        | "legacy_outcome"
        | "correct_time"
        | "auto_approved"
      attendance_status: "present" | "absent" | "half_day" | "leave"
      bill_status: "settled" | "void"
      check_in_source: "phone" | "counter_tablet" | "manual"
      customer_tier: "gold"
      discount_basis: "percent" | "amount"
      discount_row_source: "biller" | "points"
      gold_grant_route: "management" | "counter"
      inventory_unit: "kg" | "litre" | "packet" | "piece"
      line_kind: "item" | "packaging"
      marketing_batch_state: "waiting" | "released" | "done"
      marketing_campaign_state:
        | "draft"
        | "scheduled"
        | "paused"
        | "stopped"
        | "done"
      marketing_recipient_state:
        | "waiting"
        | "sending"
        | "sent"
        | "unsure"
        | "failed"
        | "not_on_whatsapp"
        | "stopped"
      marketing_sender_status:
        | "idle"
        | "sending"
        | "outside_hours"
        | "not_linked"
        | "halted"
      marketing_stop_source: "reply" | "owner"
      movement_type: "added" | "used" | "wasted" | "correction"
      order_status: "open" | "paid" | "cancelled" | "handed_over"
      packaging_mode: "off" | "per_bag" | "per_order"
      payment_method: "cash" | "upi"
      points_entry_kind: "earned" | "used" | "earned_reversed" | "used_returned"
      pricing_mode: "no_tax" | "gst_inclusive" | "gst_exclusive"
      service_type: "dine_in" | "takeaway"
    }
    CompositeTypes: {
      [_ in never]: never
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_invite_purpose: ["activation", "password_reset"],
      alert_category: [
        "inventory",
        "equipment",
        "cash_mismatch",
        "employee",
        "supplier",
        "other",
      ],
      alert_priority: ["low", "normal", "high", "urgent"],
      alert_status: ["open", "acknowledged", "resolved", "closed"],
      app_role: ["super_admin", "franchise_admin", "biller", "employee"],
      attendance_decision_kind: [
        "approve",
        "deny",
        "correct_present",
        "correct_absent",
        "allow_retry",
        "absent_allow_retry",
        "manual_present",
        "legacy_outcome",
        "correct_time",
        "auto_approved",
      ],
      attendance_status: ["present", "absent", "half_day", "leave"],
      bill_status: ["settled", "void"],
      check_in_source: ["phone", "counter_tablet", "manual"],
      customer_tier: ["gold"],
      discount_basis: ["percent", "amount"],
      discount_row_source: ["biller", "points"],
      gold_grant_route: ["management", "counter"],
      inventory_unit: ["kg", "litre", "packet", "piece"],
      line_kind: ["item", "packaging"],
      marketing_batch_state: ["waiting", "released", "done"],
      marketing_campaign_state: [
        "draft",
        "scheduled",
        "paused",
        "stopped",
        "done",
      ],
      marketing_recipient_state: [
        "waiting",
        "sending",
        "sent",
        "unsure",
        "failed",
        "not_on_whatsapp",
        "stopped",
      ],
      marketing_sender_status: [
        "idle",
        "sending",
        "outside_hours",
        "not_linked",
        "halted",
      ],
      marketing_stop_source: ["reply", "owner"],
      movement_type: ["added", "used", "wasted", "correction"],
      order_status: ["open", "paid", "cancelled", "handed_over"],
      packaging_mode: ["off", "per_bag", "per_order"],
      payment_method: ["cash", "upi"],
      points_entry_kind: ["earned", "used", "earned_reversed", "used_returned"],
      pricing_mode: ["no_tax", "gst_inclusive", "gst_exclusive"],
      service_type: ["dine_in", "takeaway"],
    },
  },
} as const

