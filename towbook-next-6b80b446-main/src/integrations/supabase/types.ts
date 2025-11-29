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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      bids: {
        Row: {
          created_at: string
          driver_id: string
          driver_notes: string | null
          eta_minutes: number
          expires_at: string
          id: string
          job_id: string
          price: number
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          driver_id: string
          driver_notes?: string | null
          eta_minutes: number
          expires_at: string
          id?: string
          job_id: string
          price: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          driver_id?: string
          driver_notes?: string | null
          eta_minutes?: number
          expires_at?: string
          id?: string
          job_id?: string
          price?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bids_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bids_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_locations: {
        Row: {
          created_at: string
          driver_id: string
          heading: number | null
          id: string
          latitude: number
          longitude: number
          speed: number | null
        }
        Insert: {
          created_at?: string
          driver_id: string
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          speed?: number | null
        }
        Update: {
          created_at?: string
          driver_id?: string
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          speed?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_locations_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      emails: {
        Row: {
          created_at: string | null
          direction: string
          from_address: string
          html_body: string | null
          id: string
          job_id: string | null
          status: string | null
          subject: string | null
          text_body: string | null
          to_address: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          direction: string
          from_address: string
          html_body?: string | null
          id?: string
          job_id?: string | null
          status?: string | null
          subject?: string | null
          text_body?: string | null
          to_address: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          direction?: string
          from_address?: string
          html_body?: string | null
          id?: string
          job_id?: string | null
          status?: string | null
          subject?: string | null
          text_body?: string | null
          to_address?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emails_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions_log: {
        Row: {
          created_at: string | null
          email: string | null
          id: string
          ip_address: string | null
          phone: string
        }
        Insert: {
          created_at?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          phone: string
        }
        Update: {
          created_at?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          phone?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          assigned_driver_id: string | null
          been_in_accident: boolean | null
          bidding_enabled: boolean | null
          bidding_ends_at: string | null
          color: string
          created_at: string
          created_by: string | null
          credit_card_last4: string | null
          credit_card_type: string | null
          customer_name: string
          customer_with_vehicle: boolean | null
          deleted_at: string | null
          destination: string | null
          distance: number | null
          distance_miles: number | null
          driver_latitude: number | null
          driver_location_updated_at: string | null
          driver_longitude: number | null
          email: string | null
          eta_is_active: boolean | null
          eta_minutes: number | null
          eta_start_time: string | null
          hellotracks_job_id: string | null
          hellotracks_sync_enabled: boolean | null
          id: string
          in_impound_lot: boolean | null
          key_with_vehicle: boolean | null
          location_type: string | null
          make: string
          max_bid_radius_miles: number | null
          model: string
          notes: string | null
          paid_at: string | null
          payment_status: string | null
          phone: string
          pickup_location: string
          price: number
          service_type: string | null
          status: Database["public"]["Enums"]["job_status"] | null
          stripe_checkout_session_id: string | null
          stripe_payment_link_id: string | null
          tracking_token: string | null
          updated_at: string
          winning_bid_id: string | null
          year: string
        }
        Insert: {
          assigned_driver_id?: string | null
          been_in_accident?: boolean | null
          bidding_enabled?: boolean | null
          bidding_ends_at?: string | null
          color: string
          created_at?: string
          created_by?: string | null
          credit_card_last4?: string | null
          credit_card_type?: string | null
          customer_name: string
          customer_with_vehicle?: boolean | null
          deleted_at?: string | null
          destination?: string | null
          distance?: number | null
          distance_miles?: number | null
          driver_latitude?: number | null
          driver_location_updated_at?: string | null
          driver_longitude?: number | null
          email?: string | null
          eta_is_active?: boolean | null
          eta_minutes?: number | null
          eta_start_time?: string | null
          hellotracks_job_id?: string | null
          hellotracks_sync_enabled?: boolean | null
          id?: string
          in_impound_lot?: boolean | null
          key_with_vehicle?: boolean | null
          location_type?: string | null
          make: string
          max_bid_radius_miles?: number | null
          model: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: string | null
          phone: string
          pickup_location: string
          price: number
          service_type?: string | null
          status?: Database["public"]["Enums"]["job_status"] | null
          stripe_checkout_session_id?: string | null
          stripe_payment_link_id?: string | null
          tracking_token?: string | null
          updated_at?: string
          winning_bid_id?: string | null
          year: string
        }
        Update: {
          assigned_driver_id?: string | null
          been_in_accident?: boolean | null
          bidding_enabled?: boolean | null
          bidding_ends_at?: string | null
          color?: string
          created_at?: string
          created_by?: string | null
          credit_card_last4?: string | null
          credit_card_type?: string | null
          customer_name?: string
          customer_with_vehicle?: boolean | null
          deleted_at?: string | null
          destination?: string | null
          distance?: number | null
          distance_miles?: number | null
          driver_latitude?: number | null
          driver_location_updated_at?: string | null
          driver_longitude?: number | null
          email?: string | null
          eta_is_active?: boolean | null
          eta_minutes?: number | null
          eta_start_time?: string | null
          hellotracks_job_id?: string | null
          hellotracks_sync_enabled?: boolean | null
          id?: string
          in_impound_lot?: boolean | null
          key_with_vehicle?: boolean | null
          location_type?: string | null
          make?: string
          max_bid_radius_miles?: number | null
          model?: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: string | null
          phone?: string
          pickup_location?: string
          price?: number
          service_type?: string | null
          status?: Database["public"]["Enums"]["job_status"] | null
          stripe_checkout_session_id?: string | null
          stripe_payment_link_id?: string | null
          tracking_token?: string | null
          updated_at?: string
          winning_bid_id?: string | null
          year?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_winning_bid_id_fkey"
            columns: ["winning_bid_id"]
            isOneToOne: false
            referencedRelation: "bids"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          created_at: string
          direction: string
          id: string
          job_id: string
          justcall_id: string | null
          message_text: string
          phone_number: string
          status: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          direction: string
          id?: string
          job_id: string
          justcall_id?: string | null
          message_text: string
          phone_number: string
          status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          direction?: string
          id?: string
          job_id?: string
          justcall_id?: string | null
          message_text?: string
          phone_number?: string
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approval_status: string
          covered_zip_codes: string[] | null
          created_at: string | null
          current_latitude: number | null
          current_longitude: number | null
          email: string | null
          hellotracks_member_email: string | null
          hellotracks_member_id: string | null
          id: string
          is_available: boolean | null
          location_updated_at: string | null
          name: string | null
          phone_number: string | null
          role: string | null
          services_offered: string[] | null
        }
        Insert: {
          approval_status?: string
          covered_zip_codes?: string[] | null
          created_at?: string | null
          current_latitude?: number | null
          current_longitude?: number | null
          email?: string | null
          hellotracks_member_email?: string | null
          hellotracks_member_id?: string | null
          id: string
          is_available?: boolean | null
          location_updated_at?: string | null
          name?: string | null
          phone_number?: string | null
          role?: string | null
          services_offered?: string[] | null
        }
        Update: {
          approval_status?: string
          covered_zip_codes?: string[] | null
          created_at?: string | null
          current_latitude?: number | null
          current_longitude?: number | null
          email?: string | null
          hellotracks_member_email?: string | null
          hellotracks_member_id?: string | null
          id?: string
          is_available?: boolean | null
          location_updated_at?: string | null
          name?: string | null
          phone_number?: string | null
          role?: string | null
          services_offered?: string[] | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calculate_distance: {
        Args: { lat1: number; lat2: number; lon1: number; lon2: number }
        Returns: number
      }
      cleanup_old_deleted_jobs: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "driver"
      job_status:
        | "waiting"
        | "dispatched"
        | "enroute"
        | "dropped_off"
        | "completed"
        | "canceled"
        | "disputed"
        | "on-site"
        | "awaiting_payment"
        | "appointment"
        | "onsite"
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
  public: {
    Enums: {
      app_role: ["admin", "driver"],
      job_status: [
        "waiting",
        "dispatched",
        "enroute",
        "dropped_off",
        "completed",
        "canceled",
        "disputed",
        "on-site",
        "awaiting_payment",
        "appointment",
        "onsite",
      ],
    },
  },
} as const
