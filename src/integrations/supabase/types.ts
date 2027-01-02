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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      academies: {
        Row: {
          ai_drafts_enabled: boolean
          availability_enabled: boolean
          checkins_enabled: boolean
          club_id: string
          concerns_enabled: boolean
          created_at: string
          dpia_signed_by: string | null
          dpia_signed_on: string | null
          early_years_enabled: boolean
          eppp_category: number | null
          fa_registration_number: string | null
          founded_year: number | null
          framework: string
          growth_enabled: boolean
          joining_enabled: boolean
          head_of_academy_user_id: string | null
          id: string
          level: string | null
          logo_url: string | null
          mind_enabled: boolean
          name: string
          performance_app_url: string | null
          practice_enabled: boolean
          recovery_enabled: boolean
          school_enabled: boolean
          standards_season: string
          trial_match_limit: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_drafts_enabled?: boolean
          availability_enabled?: boolean
          checkins_enabled?: boolean
          club_id: string
          concerns_enabled?: boolean
          created_at?: string
          dpia_signed_by?: string | null
          dpia_signed_on?: string | null
          early_years_enabled?: boolean
          eppp_category?: number | null
          fa_registration_number?: string | null
          founded_year?: number | null
          framework: string
          growth_enabled?: boolean
          joining_enabled?: boolean
          head_of_academy_user_id?: string | null
          id?: string
          level?: string | null
          logo_url?: string | null
          mind_enabled?: boolean
          name: string
          performance_app_url?: string | null
          practice_enabled?: boolean
          recovery_enabled?: boolean
          school_enabled?: boolean
          standards_season?: string
          trial_match_limit?: number
          updated_at?: string
        }
        Update: {
          ai_drafts_enabled?: boolean
          availability_enabled?: boolean
          checkins_enabled?: boolean
          club_id?: string
          concerns_enabled?: boolean
          created_at?: string
          dpia_signed_by?: string | null
          dpia_signed_on?: string | null
          early_years_enabled?: boolean
          eppp_category?: number | null
          fa_registration_number?: string | null
          founded_year?: number | null
          framework?: string
          growth_enabled?: boolean
          joining_enabled?: boolean
          head_of_academy_user_id?: string | null
          id?: string
          level?: string | null
          logo_url?: string | null
          mind_enabled?: boolean
          name?: string
          performance_app_url?: string | null
          practice_enabled?: boolean
          recovery_enabled?: boolean
          school_enabled?: boolean
          standards_season?: string
          trial_match_limit?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "academies_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academies_framework_fkey"
            columns: ["framework"]
            isOneToOne: false
            referencedRelation: "academy_rulebooks"
            referencedColumns: ["framework"]
          },
          {
            foreignKeyName: "academies_head_of_academy_user_id_fkey"
            columns: ["head_of_academy_user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academies_head_of_academy_user_id_fkey"
            columns: ["head_of_academy_user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academies_head_of_academy_user_id_fkey"
            columns: ["head_of_academy_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academies_head_of_academy_user_id_fkey"
            columns: ["head_of_academy_user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_actions: {
        Row: {
          added_by_name: string
          body: string
          created_at: string
          done_at: string | null
          due_on: string
          id: string
          owner_id: string
          owner_name: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          body: string
          created_at?: string
          done_at?: string | null
          due_on: string
          id?: string
          owner_id: string
          owner_name: string
          player_id: string
        }
        Update: {
          added_by_name?: string
          body?: string
          created_at?: string
          done_at?: string | null
          due_on?: string
          id?: string
          owner_id?: string
          owner_name?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_actions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_aftercare: {
        Row: {
          academy_id: string
          contact_details: string
          contact_name: string
          created_at: string
          ends_on: string
          id: string
          left_on: string
          next_place: string | null
          owner_name: string
          player_id: string | null
          player_name: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          contact_details: string
          contact_name: string
          created_at?: string
          ends_on: string
          id?: string
          left_on: string
          next_place?: string | null
          owner_name: string
          player_id?: string | null
          player_name: string
        }
        Update: {
          academy_id?: string
          contact_details?: string
          contact_name?: string
          created_at?: string
          ends_on?: string
          id?: string
          left_on?: string
          next_place?: string | null
          owner_name?: string
          player_id?: string | null
          player_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_aftercare_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_aftercare_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_aftercare_calls: {
        Row: {
          aftercare_id: string
          done_by_name: string | null
          done_on: string | null
          due_on: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          aftercare_id: string
          done_by_name?: string | null
          done_on?: string | null
          due_on: string
          id?: string
          note?: string | null
        }
        Update: {
          aftercare_id?: string
          done_by_name?: string | null
          done_on?: string | null
          due_on?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_aftercare_calls_aftercare_id_fkey"
            columns: ["aftercare_id"]
            isOneToOne: false
            referencedRelation: "academy_aftercare"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_band_groups: {
        Row: {
          academy_id: string
          added_by_name: string
          created_at: string
          id: string
          on_day: string
          place: string | null
          starts_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          added_by_name: string
          created_at?: string
          id?: string
          on_day: string
          place?: string | null
          starts_at?: string | null
          title: string
        }
        Update: {
          academy_id?: string
          added_by_name?: string
          created_at?: string
          id?: string
          on_day?: string
          place?: string | null
          starts_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_band_groups_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_band_players: {
        Row: {
          group_id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          player_id: string
        }
        Update: {
          group_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_band_players_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "academy_band_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_band_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_coach_log: {
        Row: {
          academy_id: string
          added_by: string
          added_by_name: string
          created_at: string
          hours: number | null
          id: string
          kind: string
          learned: string | null
          on_day: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          added_by?: string
          added_by_name?: string
          created_at?: string
          hours?: number | null
          id?: string
          kind: string
          learned?: string | null
          on_day: string
          title: string
          user_id: string
        }
        Update: {
          academy_id?: string
          added_by?: string
          added_by_name?: string
          created_at?: string
          hours?: number | null
          id?: string
          kind?: string
          learned?: string | null
          on_day?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_coach_log_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_coach_plans: {
        Row: {
          academy_id: string
          review_on: string | null
          season: string
          support: string | null
          updated_at: string
          updated_by_name: string
          user_id: string
          working_on: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          review_on?: string | null
          season: string
          support?: string | null
          updated_at?: string
          updated_by_name?: string
          user_id: string
          working_on: string
        }
        Update: {
          academy_id?: string
          review_on?: string | null
          season?: string
          support?: string | null
          updated_at?: string
          updated_by_name?: string
          user_id?: string
          working_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_coach_plans_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_concern_openings: {
        Row: {
          concern_id: string
          id: string
          opened_at: string
          opened_by: string | null
          opened_by_name: string
        }
        ComputedFields: never
        Insert: {
          concern_id: string
          id?: string
          opened_at?: string
          opened_by?: string | null
          opened_by_name: string
        }
        Update: {
          concern_id?: string
          id?: string
          opened_at?: string
          opened_by?: string | null
          opened_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_concern_openings_concern_id_fkey"
            columns: ["concern_id"]
            isOneToOne: false
            referencedRelation: "academy_concerns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_concern_openings_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_concern_openings_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_concern_openings_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_concern_openings_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_concerns: {
        Row: {
          about: string | null
          academy_id: string
          alerted_at: string | null
          body: string
          comet_reference: string | null
          id: string
          number: number
          player_id: string | null
          received_at: string | null
          received_by_name: string | null
          recorded_at: string | null
          reported_at: string
          reporter_id: string | null
          reporter_name: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          academy_id: string
          alerted_at?: string | null
          body: string
          comet_reference?: string | null
          id?: string
          number: number
          player_id?: string | null
          received_at?: string | null
          received_by_name?: string | null
          recorded_at?: string | null
          reported_at?: string
          reporter_id?: string | null
          reporter_name: string
        }
        Update: {
          about?: string | null
          academy_id?: string
          alerted_at?: string | null
          body?: string
          comet_reference?: string | null
          id?: string
          number?: number
          player_id?: string | null
          received_at?: string | null
          received_by_name?: string | null
          recorded_at?: string | null
          reported_at?: string
          reporter_id?: string | null
          reporter_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_concerns_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_concerns_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_concerns_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_concerns_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_concerns_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_concerns_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_curriculum: {
        Row: {
          academy_id: string
          age_group: string
          archived_at: string | null
          corner: string
          created_at: string
          detail: string | null
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          age_group: string
          archived_at?: string | null
          corner: string
          created_at?: string
          detail?: string | null
          id?: string
          title: string
        }
        Update: {
          academy_id?: string
          age_group?: string
          archived_at?: string | null
          corner?: string
          created_at?: string
          detail?: string | null
          id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_curriculum_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_evidence: {
        Row: {
          academy_id: string
          current_until: string | null
          owner_name: string | null
          standard_id: string
          summary: string
          updated_at: string
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          current_until?: string | null
          owner_name?: string | null
          standard_id: string
          summary: string
          updated_at?: string
          updated_by_name?: string
        }
        Update: {
          academy_id?: string
          current_until?: string | null
          owner_name?: string | null
          standard_id?: string
          summary?: string
          updated_at?: string
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_evidence_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_evidence_standard_id_fkey"
            columns: ["standard_id"]
            isOneToOne: false
            referencedRelation: "academy_standards"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_exams: {
        Row: {
          added_by_name: string
          created_at: string
          ends_on: string
          id: string
          player_id: string
          starts_on: string
          what: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          created_at?: string
          ends_on: string
          id?: string
          player_id: string
          starts_on: string
          what: string
        }
        Update: {
          added_by_name?: string
          created_at?: string
          ends_on?: string
          id?: string
          player_id?: string
          starts_on?: string
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_exams_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_food_guides: {
        Row: {
          academy_id: string
          approved_by: string | null
          approved_on: string | null
          approved_qualification: string | null
          body: string
          id: string
          moment: string
          review_on: string | null
          title: string
          updated_at: string
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          approved_by?: string | null
          approved_on?: string | null
          approved_qualification?: string | null
          body: string
          id?: string
          moment: string
          review_on?: string | null
          title: string
          updated_at?: string
          updated_by_name?: string
        }
        Update: {
          academy_id?: string
          approved_by?: string | null
          approved_on?: string | null
          approved_qualification?: string | null
          body?: string
          id?: string
          moment?: string
          review_on?: string | null
          title?: string
          updated_at?: string
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_food_guides_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_futures: {
        Row: {
          added_by_name: string
          created_at: string
          family_told_on: string | null
          player_id: string
          review_on: string
          support: string
          why: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          created_at?: string
          family_told_on?: string | null
          player_id: string
          review_on: string
          support: string
          why: string
        }
        Update: {
          added_by_name?: string
          created_at?: string
          family_told_on?: string | null
          player_id?: string
          review_on?: string
          support?: string
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_futures_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_goal_clips: {
        Row: {
          added_by_name: string
          answer: string | null
          answered_at: string | null
          answered_by_name: string | null
          audience: string
          created_at: string
          goal_id: string
          id: string
          moment: string | null
          player_id: string
          position: string | null
          question: string | null
          starts_at_seconds: number | null
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          answer?: string | null
          answered_at?: string | null
          answered_by_name?: string | null
          audience?: string
          created_at?: string
          goal_id: string
          id?: string
          moment?: string | null
          player_id: string
          position?: string | null
          question?: string | null
          starts_at_seconds?: number | null
          title: string
          url: string
        }
        Update: {
          added_by_name?: string
          answer?: string | null
          answered_at?: string | null
          answered_by_name?: string | null
          audience?: string
          created_at?: string
          goal_id?: string
          id?: string
          moment?: string | null
          player_id?: string
          position?: string | null
          question?: string | null
          starts_at_seconds?: number | null
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_goal_clips_goal_id_player_id_fkey"
            columns: ["goal_id", "player_id"]
            isOneToOne: false
            referencedRelation: "academy_goals"
            referencedColumns: ["id", "player_id"]
          },
        ]
      }
      academy_goals: {
        Row: {
          corner: string
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          player_id: string
          status: string
          title: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corner: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          player_id: string
          status?: string
          title: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          corner?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          player_id?: string
          status?: string
          title?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_goals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_growth: {
        Row: {
          created_at: string
          height_cm: number
          id: string
          joint_pain: boolean
          measured_on: string
          player_id: string
          predicted_adult_cm: number | null
          recorded_by: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height_cm: number
          id?: string
          joint_pain?: boolean
          measured_on: string
          player_id: string
          predicted_adult_cm?: number | null
          recorded_by?: string | null
          weight_kg?: number | null
        }
        Update: {
          created_at?: string
          height_cm?: number
          id?: string
          joint_pain?: boolean
          measured_on?: string
          player_id?: string
          predicted_adult_cm?: number | null
          recorded_by?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_growth_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_growth_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_growth_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_growth_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_growth_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_milestones: {
        Row: {
          added_by_name: string
          created_at: string
          detail: string | null
          ends_on: string | null
          happened_on: string
          id: string
          kind: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          created_at?: string
          detail?: string | null
          ends_on?: string | null
          happened_on: string
          id?: string
          kind: string
          player_id: string
        }
        Update: {
          added_by_name?: string
          created_at?: string
          detail?: string | null
          ends_on?: string | null
          happened_on?: string
          id?: string
          kind?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_milestones_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_mind_focus: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          player_id: string
          practice: string
          set_by_name: string
          skill: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          player_id: string
          practice: string
          set_by_name?: string
          skill: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          player_id?: string
          practice?: string
          set_by_name?: string
          skill?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_mind_focus_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_mind_tries: {
        Row: {
          day: string
          focus_id: string
          helped: string
        }
        ComputedFields: never
        Insert: {
          day: string
          focus_id: string
          helped: string
        }
        Update: {
          day?: string
          focus_id?: string
          helped?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_mind_tries_focus_id_fkey"
            columns: ["focus_id"]
            isOneToOne: false
            referencedRelation: "academy_mind_focus"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_needs: {
        Row: {
          academy_id: string
          age_group: string
          by_date: string | null
          created_at: string
          id: string
          met_on: string | null
          places: number
          position: string
          why: string | null
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          age_group: string
          by_date?: string | null
          created_at?: string
          id?: string
          met_on?: string | null
          places?: number
          position: string
          why?: string | null
        }
        Update: {
          academy_id?: string
          age_group?: string
          by_date?: string | null
          created_at?: string
          id?: string
          met_on?: string | null
          places?: number
          position?: string
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_needs_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_notes: {
        Row: {
          audience: string
          author_id: string | null
          author_name: string
          body: string
          created_at: string
          goal_id: string | null
          id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          author_id?: string | null
          author_name?: string
          body: string
          created_at?: string
          goal_id?: string | null
          id?: string
          player_id: string
        }
        Update: {
          audience?: string
          author_id?: string | null
          author_name?: string
          body?: string
          created_at?: string
          goal_id?: string | null
          id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_notes_goal_id_player_id_fkey"
            columns: ["goal_id", "player_id"]
            isOneToOne: false
            referencedRelation: "academy_goals"
            referencedColumns: ["id", "player_id"]
          },
          {
            foreignKeyName: "academy_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_open_sessions: {
        Row: {
          academy_id: string
          at_time: string | null
          born_late: number | null
          came: number | null
          created_at: string
          id: string
          kind: string
          note: string | null
          oldest: number
          on_date: string
          partner: string | null
          place: string
          youngest: number
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          at_time?: string | null
          born_late?: number | null
          came?: number | null
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          oldest: number
          on_date: string
          partner?: string | null
          place: string
          youngest: number
        }
        Update: {
          academy_id?: string
          at_time?: string | null
          born_late?: number | null
          came?: number | null
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          oldest?: number
          on_date?: string
          partner?: string | null
          place?: string
          youngest?: number
        }
        Relationships: [
          {
            foreignKeyName: "academy_open_sessions_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_pathway: {
        Row: {
          next_step: string | null
          plan: string
          player_id: string
          season: string
          tell_by: string | null
          told_on: string | null
          updated_at: string
          updated_by_name: string
        }
        ComputedFields: never
        Insert: {
          next_step?: string | null
          plan?: string
          player_id: string
          season: string
          tell_by?: string | null
          told_on?: string | null
          updated_at?: string
          updated_by_name?: string
        }
        Update: {
          next_step?: string | null
          plan?: string
          player_id?: string
          season?: string
          tell_by?: string | null
          told_on?: string | null
          updated_at?: string
          updated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_pathway_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_play_down: {
        Row: {
          approved_on: string | null
          created_at: string
          expires_on: string | null
          id: string
          player_id: string
          status: string
          submitted_on: string
        }
        ComputedFields: never
        Insert: {
          approved_on?: string | null
          created_at?: string
          expires_on?: never
          id?: string
          player_id: string
          status?: string
          submitted_on?: string
        }
        Update: {
          approved_on?: string | null
          created_at?: string
          expires_on?: never
          id?: string
          player_id?: string
          status?: string
          submitted_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_play_down_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_practice: {
        Row: {
          added_by_name: string
          created_at: string
          day: string
          id: string
          kind: string
          minutes: number
          player_id: string
          what: string | null
        }
        ComputedFields: never
        Insert: {
          added_by_name: string
          created_at?: string
          day: string
          id?: string
          kind: string
          minutes: number
          player_id: string
          what?: string | null
        }
        Update: {
          added_by_name?: string
          created_at?: string
          day?: string
          id?: string
          kind?: string
          minutes?: number
          player_id?: string
          what?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_practice_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_prospects: {
        Row: {
          academy_id: string
          age_group: string
          birth_date: string | null
          club_agreed_by: string | null
          club_agreed_on: string | null
          club_asked_on: string | null
          created_at: string
          created_by: string | null
          current_club: string | null
          decision_explained_on: string | null
          decision_on: string | null
          delete_after: string
          family_told_on: string | null
          feedback: string | null
          feedback_given_on: string | null
          found_through: string | null
          id: string
          league_confirmed_on: string | null
          look_again_on: string | null
          medical_received_on: string | null
          name: string
          next_step: string | null
          parents_agreed_on: string | null
          position: string | null
          registered_with: string | null
          registration_checked_on: string | null
          school_told_on: string | null
          stage: string
          travel_checked_on: string | null
          trial_contact: string | null
          trial_ends_on: string | null
          trial_extended_on: string | null
          trial_started_on: string | null
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          age_group: string
          birth_date?: string | null
          club_agreed_by?: string | null
          club_agreed_on?: string | null
          club_asked_on?: string | null
          created_at?: string
          created_by?: string | null
          current_club?: string | null
          decision_explained_on?: string | null
          decision_on?: string | null
          delete_after?: string
          family_told_on?: string | null
          feedback?: string | null
          feedback_given_on?: string | null
          found_through?: string | null
          id?: string
          league_confirmed_on?: string | null
          look_again_on?: string | null
          medical_received_on?: string | null
          name: string
          next_step?: string | null
          parents_agreed_on?: string | null
          position?: string | null
          registered_with?: string | null
          registration_checked_on?: string | null
          school_told_on?: string | null
          stage?: string
          travel_checked_on?: string | null
          trial_contact?: string | null
          trial_ends_on?: string | null
          trial_extended_on?: string | null
          trial_started_on?: string | null
        }
        Update: {
          academy_id?: string
          age_group?: string
          birth_date?: string | null
          club_agreed_by?: string | null
          club_agreed_on?: string | null
          club_asked_on?: string | null
          created_at?: string
          created_by?: string | null
          current_club?: string | null
          decision_explained_on?: string | null
          decision_on?: string | null
          delete_after?: string
          family_told_on?: string | null
          feedback?: string | null
          feedback_given_on?: string | null
          found_through?: string | null
          id?: string
          league_confirmed_on?: string | null
          look_again_on?: string | null
          medical_received_on?: string | null
          name?: string
          next_step?: string | null
          parents_agreed_on?: string | null
          position?: string | null
          registered_with?: string | null
          registration_checked_on?: string | null
          school_told_on?: string | null
          stage?: string
          travel_checked_on?: string | null
          trial_contact?: string | null
          trial_ends_on?: string | null
          trial_extended_on?: string | null
          trial_started_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_prospects_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_prospects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_prospects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_prospects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_prospects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_rebuild_old_summaries: {
        Row: {
          performance_summary: NonNullable<Json>
          player_id: string
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          performance_summary: NonNullable<Json>
          player_id: string
          saved_at?: string
        }
        Update: {
          performance_summary?: NonNullable<Json>
          player_id?: string
          saved_at?: string
        }
        Relationships: []
      }
      academy_review_voices: {
        Row: {
          author_id: string
          author_name: string
          body: string
          id: string
          review_id: string
          updated_at: string
          voice: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          body: string
          id?: string
          review_id: string
          updated_at?: string
          voice: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          id?: string
          review_id?: string
          updated_at?: string
          voice?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_review_voices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_review_voices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_review_voices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_review_voices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_review_voices_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "academy_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_reviews: {
        Row: {
          agreed: string | null
          coach_name: string | null
          coach_signed_at: string | null
          coach_signed_by: string | null
          created_at: string
          due_on: string
          id: string
          meeting_time: string | null
          parent_coming_at: string | null
          parent_name: string | null
          parent_signed_at: string | null
          parent_signed_by: string | null
          place: string | null
          player_id: string
          with_parent: boolean
        }
        ComputedFields: never
        Insert: {
          agreed?: string | null
          coach_name?: string | null
          coach_signed_at?: string | null
          coach_signed_by?: string | null
          created_at?: string
          due_on: string
          id?: string
          meeting_time?: string | null
          parent_coming_at?: string | null
          parent_name?: string | null
          parent_signed_at?: string | null
          parent_signed_by?: string | null
          place?: string | null
          player_id: string
          with_parent?: boolean
        }
        Update: {
          agreed?: string | null
          coach_name?: string | null
          coach_signed_at?: string | null
          coach_signed_by?: string | null
          created_at?: string
          due_on?: string
          id?: string
          meeting_time?: string | null
          parent_coming_at?: string | null
          parent_name?: string | null
          parent_signed_at?: string | null
          parent_signed_by?: string | null
          place?: string | null
          player_id?: string
          with_parent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "academy_reviews_coach_signed_by_fkey"
            columns: ["coach_signed_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_reviews_coach_signed_by_fkey"
            columns: ["coach_signed_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_reviews_coach_signed_by_fkey"
            columns: ["coach_signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_reviews_coach_signed_by_fkey"
            columns: ["coach_signed_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_reviews_parent_signed_by_fkey"
            columns: ["parent_signed_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_reviews_parent_signed_by_fkey"
            columns: ["parent_signed_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_reviews_parent_signed_by_fkey"
            columns: ["parent_signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_reviews_parent_signed_by_fkey"
            columns: ["parent_signed_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_reviews_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_rulebooks: {
        Row: {
          academy_consent: boolean
          background_check: string
          case_system: string | null
          club_first: string
          early_last: number
          first_aid_needed: boolean
          framework: string
          league_confirms_trial: boolean
          level_label: string | null
          levels: NonNullable<Json>
          name: string
          nation: string
          new_year_on: string | null
          notice_days: number
          play_down_by: string | null
          play_down_opens: number[] | null
          policy_yearly: boolean
          recruitment_ready: boolean
          school_notice: boolean
          scout_with_league: boolean
          season: string
          source: string | null
          standards_from: string | null
          talent_ok: string[]
          travel_older_minutes: number | null
          travel_young_minutes: number | null
          trial_extra_weeks: number | null
          trial_match_free_age: string | null
          trial_matches_counted: boolean
          trial_weeks: number | null
          trialists_a_match: string | null
          visit_notice: string
          visit_notice_hours: number | null
          wellbeing_years: number | null
          year_starts: number
        }
        ComputedFields: never
        Insert: {
          academy_consent?: boolean
          background_check: string
          case_system?: string | null
          club_first?: string
          early_last?: number
          first_aid_needed?: boolean
          framework: string
          league_confirms_trial?: boolean
          level_label?: string | null
          levels?: NonNullable<Json>
          name: string
          nation: string
          new_year_on?: string | null
          notice_days?: number
          play_down_by?: string | null
          play_down_opens?: number[] | null
          policy_yearly?: boolean
          recruitment_ready?: boolean
          school_notice?: boolean
          scout_with_league?: boolean
          season: string
          source?: string | null
          standards_from?: string | null
          talent_ok?: string[]
          travel_older_minutes?: number | null
          travel_young_minutes?: number | null
          trial_extra_weeks?: number | null
          trial_match_free_age?: string | null
          trial_matches_counted?: boolean
          trial_weeks?: number | null
          trialists_a_match?: string | null
          visit_notice?: string
          visit_notice_hours?: number | null
          wellbeing_years?: number | null
          year_starts?: number
        }
        Update: {
          academy_consent?: boolean
          background_check?: string
          case_system?: string | null
          club_first?: string
          early_last?: number
          first_aid_needed?: boolean
          framework?: string
          league_confirms_trial?: boolean
          level_label?: string | null
          levels?: NonNullable<Json>
          name?: string
          nation?: string
          new_year_on?: string | null
          notice_days?: number
          play_down_by?: string | null
          play_down_opens?: number[] | null
          policy_yearly?: boolean
          recruitment_ready?: boolean
          school_notice?: boolean
          scout_with_league?: boolean
          season?: string
          source?: string | null
          standards_from?: string | null
          talent_ok?: string[]
          travel_older_minutes?: number | null
          travel_young_minutes?: number | null
          trial_extra_weeks?: number | null
          trial_match_free_age?: string | null
          trial_matches_counted?: boolean
          trial_weeks?: number | null
          trialists_a_match?: string | null
          visit_notice?: string
          visit_notice_hours?: number | null
          wellbeing_years?: number | null
          year_starts?: number
        }
        Relationships: []
      }
      academy_school_notes: {
        Row: {
          attendance: number | null
          author_name: string
          created_at: string
          going: string
          id: string
          note: string | null
          noted_on: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          attendance?: number | null
          author_name?: string
          created_at?: string
          going: string
          id?: string
          note?: string | null
          noted_on?: string
          player_id: string
        }
        Update: {
          attendance?: number | null
          author_name?: string
          created_at?: string
          going?: string
          id?: string
          note?: string | null
          noted_on?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_school_notes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_scout_reports: {
        Row: {
          advice: string
          author_id: string | null
          author_name: string
          body: string
          created_at: string
          decisions: string | null
          id: string
          minutes_watched: number | null
          movement: string | null
          on_ball: string | null
          played_as: string | null
          prospect_id: string
          response: string | null
          seen_how: string
          seen_on: string
          size_beside: string | null
          with_others: string | null
        }
        ComputedFields: never
        Insert: {
          advice: string
          author_id?: string | null
          author_name?: string
          body: string
          created_at?: string
          decisions?: string | null
          id?: string
          minutes_watched?: number | null
          movement?: string | null
          on_ball?: string | null
          played_as?: string | null
          prospect_id: string
          response?: string | null
          seen_how?: string
          seen_on?: string
          size_beside?: string | null
          with_others?: string | null
        }
        Update: {
          advice?: string
          author_id?: string | null
          author_name?: string
          body?: string
          created_at?: string
          decisions?: string | null
          id?: string
          minutes_watched?: number | null
          movement?: string | null
          on_ball?: string | null
          played_as?: string | null
          prospect_id?: string
          response?: string | null
          seen_how?: string
          seen_on?: string
          size_beside?: string | null
          with_others?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_scout_reports_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_scout_reports_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_scout_reports_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_scout_reports_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_scout_reports_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "academy_prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_scout_visits: {
        Row: {
          academy_id: string
          age_group: string | null
          created_at: string
          done_at: string | null
          host: string
          host_agreed_on: string | null
          host_told_at: string | null
          id: string
          kind: string
          opponent: string | null
          place: string | null
          scout_id: string
          scout_name: string
          starts_at: string
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          age_group?: string | null
          created_at?: string
          done_at?: string | null
          host: string
          host_agreed_on?: string | null
          host_told_at?: string | null
          id?: string
          kind: string
          opponent?: string | null
          place?: string | null
          scout_id: string
          scout_name?: string
          starts_at: string
          summary?: string | null
        }
        Update: {
          academy_id?: string
          age_group?: string | null
          created_at?: string
          done_at?: string | null
          host?: string
          host_agreed_on?: string | null
          host_told_at?: string | null
          id?: string
          kind?: string
          opponent?: string | null
          place?: string | null
          scout_id?: string
          scout_name?: string
          starts_at?: string
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_scout_visits_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_scout_visits_scout_id_fkey"
            columns: ["scout_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_scout_visits_scout_id_fkey"
            columns: ["scout_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_scout_visits_scout_id_fkey"
            columns: ["scout_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_scout_visits_scout_id_fkey"
            columns: ["scout_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_scouts: {
        Row: {
          academy_id: string
          appraisal_on: string | null
          area: string | null
          background_on: string | null
          card_ends_on: string | null
          code_on: string | null
          id: string
          league_on: string | null
          references_on: string | null
          talent_id: string
          updated_at: string
          user_id: string
          wellbeing_on: string | null
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          appraisal_on?: string | null
          area?: string | null
          background_on?: string | null
          card_ends_on?: string | null
          code_on?: string | null
          id?: string
          league_on?: string | null
          references_on?: string | null
          talent_id?: string
          updated_at?: string
          user_id: string
          wellbeing_on?: string | null
        }
        Update: {
          academy_id?: string
          appraisal_on?: string | null
          area?: string | null
          background_on?: string | null
          card_ends_on?: string | null
          code_on?: string | null
          id?: string
          league_on?: string | null
          references_on?: string | null
          talent_id?: string
          updated_at?: string
          user_id?: string
          wellbeing_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_scouts_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_scouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_scouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_scouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_scouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_session_topics: {
        Row: {
          added_by_name: string
          created_at: string
          event_id: string
          id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          added_by_name?: string
          created_at?: string
          event_id: string
          id?: string
          topic_id: string
        }
        Update: {
          added_by_name?: string
          created_at?: string
          event_id?: string
          id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_session_topics_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_session_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "academy_curriculum"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_settings: {
        Row: {
          academy_id: string | null
          academy_name: string | null
          address: string | null
          contact_email: string | null
          contact_phone: string | null
          gps_provider: string | null
          hudl_enabled: boolean
          id: string
          logo_url: string | null
          min_reports_for_trial: number
          sync_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academy_id?: string | null
          academy_name?: string | null
          address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          gps_provider?: string | null
          hudl_enabled?: boolean
          id?: string
          logo_url?: string | null
          min_reports_for_trial?: number
          sync_enabled?: boolean
          updated_at?: string
        }
        Update: {
          academy_id?: string | null
          academy_name?: string | null
          address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          gps_provider?: string | null
          hudl_enabled?: boolean
          id?: string
          logo_url?: string | null
          min_reports_for_trial?: number
          sync_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_settings_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: true
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_squads: {
        Row: {
          academy_id: string
          created_at: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          created_at?: string
          team_id: string
        }
        Update: {
          academy_id?: string
          created_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_squads_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "academy_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_staff_checks: {
        Row: {
          academy_id: string
          background_again_on: string | null
          background_on: string | null
          first_aid_until: string | null
          id: string
          left_on: string | null
          licence: string | null
          licence_until: string | null
          policy_on: string | null
          references_on: string | null
          updated_at: string
          updated_by_name: string
          user_id: string
          wellbeing_on: string | null
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          background_again_on?: string | null
          background_on?: string | null
          first_aid_until?: string | null
          id?: string
          left_on?: string | null
          licence?: string | null
          licence_until?: string | null
          policy_on?: string | null
          references_on?: string | null
          updated_at?: string
          updated_by_name?: string
          user_id: string
          wellbeing_on?: string | null
        }
        Update: {
          academy_id?: string
          background_again_on?: string | null
          background_on?: string | null
          first_aid_until?: string | null
          id?: string
          left_on?: string | null
          licence?: string | null
          licence_until?: string | null
          policy_on?: string | null
          references_on?: string | null
          updated_at?: string
          updated_by_name?: string
          user_id?: string
          wellbeing_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "academy_staff_checks_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_staff_checks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_standards: {
        Row: {
          code: string
          framework: string
          id: string
          level: string
          measure: string | null
          season: string
          sort: number
          target: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          code: string
          framework: string
          id?: string
          level: string
          measure?: string | null
          season: string
          sort?: number
          target?: number | null
          title: string
        }
        Update: {
          code?: string
          framework?: string
          id?: string
          level?: string
          measure?: string | null
          season?: string
          sort?: number
          target?: number | null
          title?: string
        }
        Relationships: []
      }
      academy_training_changes: {
        Row: {
          created_at: string
          ended_at: string | null
          ends_on: string
          id: string
          player_id: string
          set_by: string | null
          set_by_name: string
          starts_on: string
          what: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          ends_on: string
          id?: string
          player_id: string
          set_by?: string | null
          set_by_name?: string
          starts_on?: string
          what: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          ends_on?: string
          id?: string
          player_id?: string
          set_by?: string | null
          set_by_name?: string
          starts_on?: string
          what?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_training_changes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_training_changes_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "academy_training_changes_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "academy_training_changes_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_training_changes_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      academy_trial_matches: {
        Row: {
          created_at: string
          id: string
          kind: string
          note: string | null
          opponent: string | null
          played_on: string
          prospect_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          opponent?: string | null
          played_on?: string
          prospect_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          opponent?: string | null
          played_on?: string
          prospect_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_trial_matches_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "academy_prospects"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_views: {
        Row: {
          answers: Json
          author_id: string
          author_name: string
          given_at: string
          id: string
          review_id: string
          seen: string
        }
        ComputedFields: never
        Insert: {
          answers: Json
          author_id: string
          author_name: string
          given_at?: string
          id?: string
          review_id: string
          seen: string
        }
        Update: {
          answers?: Json
          author_id?: string
          author_name?: string
          given_at?: string
          id?: string
          review_id?: string
          seen?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_views_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_views_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "academy_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_visit_players: {
        Row: {
          prospect_id: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          prospect_id: string
          visit_id: string
        }
        Update: {
          prospect_id?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_visit_players_prospect_id_fkey"
            columns: ["prospect_id"]
            isOneToOne: false
            referencedRelation: "academy_prospects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_visit_players_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "academy_scout_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_workshop_players: {
        Row: {
          player_id: string
          workshop_id: string
        }
        ComputedFields: never
        Insert: {
          player_id: string
          workshop_id: string
        }
        Update: {
          player_id?: string
          workshop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_workshop_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academy_workshop_players_workshop_id_fkey"
            columns: ["workshop_id"]
            isOneToOne: false
            referencedRelation: "academy_workshops"
            referencedColumns: ["id"]
          },
        ]
      }
      academy_workshops: {
        Row: {
          academy_id: string
          added_by_name: string
          created_at: string
          held_on: string
          id: string
          led_by: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          added_by_name?: string
          created_at?: string
          held_on: string
          id?: string
          led_by?: string | null
          title: string
        }
        Update: {
          academy_id?: string
          added_by_name?: string
          created_at?: string
          held_on?: string
          id?: string
          led_by?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "academy_workshops_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_training_recommendations: {
        Row: {
          confidence_score: number | null
          created_at: string
          difficulty_level: number
          expires_at: string | null
          focus_areas: string[] | null
          id: string
          player_id: string
          reasoning: string | null
          recommendation_data: NonNullable<Json>
          recommended_drills: string[] | null
          status: string
        }
        ComputedFields: never
        Insert: {
          confidence_score?: number | null
          created_at?: string
          difficulty_level?: number
          expires_at?: string | null
          focus_areas?: string[] | null
          id?: string
          player_id: string
          reasoning?: string | null
          recommendation_data?: NonNullable<Json>
          recommended_drills?: string[] | null
          status?: string
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          difficulty_level?: number
          expires_at?: string | null
          focus_areas?: string[] | null
          id?: string
          player_id?: string
          reasoning?: string | null
          recommendation_data?: NonNullable<Json>
          recommended_drills?: string[] | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_training_recommendations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          id: string
          ip_address: unknown
          new_data: Json | null
          old_data: Json | null
          operation: string
          table_name: string
          timestamp: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
          operation: string
          table_name: string
          timestamp?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          id?: string
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
          operation?: string
          table_name?: string
          timestamp?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      checkin_agreements: {
        Row: {
          agreed_at: string
          agreed_by: string | null
          agreed_by_name: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string
          agreed_by?: string | null
          agreed_by_name: string
          player_id: string
        }
        Update: {
          agreed_at?: string
          agreed_by?: string | null
          agreed_by_name?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkin_agreements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      checkins: {
        Row: {
          body: number
          day: string
          energy: number
          id: string
          mood: number
          player_id: string
          seen_at: string | null
          seen_by_name: string | null
          sleep: number
          talk_to: string | null
          written_at: string
        }
        ComputedFields: never
        Insert: {
          body: number
          day: string
          energy: number
          id?: string
          mood: number
          player_id: string
          seen_at?: string | null
          seen_by_name?: string | null
          sleep: number
          talk_to?: string | null
          written_at?: string
        }
        Update: {
          body?: number
          day?: string
          energy?: number
          id?: string
          mood?: number
          player_id?: string
          seen_at?: string | null
          seen_by_name?: string | null
          sleep?: number
          talk_to?: string | null
          written_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      club_join_codes: {
        Row: {
          club_id: string
          code: string
          created_at: string
          created_by: string | null
          current_uses: number | null
          expires_at: string
          id: string
          is_active: boolean
          max_uses: number | null
          role_type: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          code: string
          created_at?: string
          created_by?: string | null
          current_uses?: number | null
          expires_at?: string
          id?: string
          is_active?: boolean
          max_uses?: number | null
          role_type: string
        }
        Update: {
          club_id?: string
          code?: string
          created_at?: string
          created_by?: string | null
          current_uses?: number | null
          expires_at?: string
          id?: string
          is_active?: boolean
          max_uses?: number | null
          role_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_join_codes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_media: {
        Row: {
          assessment_signed_by: string | null
          assessment_signed_on: string | null
          club_id: string
          full_matches_ok: boolean
          numbers_on: boolean
          updated_at: string
          updated_by_name: string | null
          video_on: boolean
        }
        ComputedFields: never
        Insert: {
          assessment_signed_by?: string | null
          assessment_signed_on?: string | null
          club_id: string
          full_matches_ok?: boolean
          numbers_on?: boolean
          updated_at?: string
          updated_by_name?: string | null
          video_on?: boolean
        }
        Update: {
          assessment_signed_by?: string | null
          assessment_signed_on?: string | null
          club_id?: string
          full_matches_ok?: boolean
          numbers_on?: boolean
          updated_at?: string
          updated_by_name?: string | null
          video_on?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "club_media_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: true
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_officials: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          club_id: string
          created_at: string
          id: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          club_id: string
          created_at?: string
          id?: string
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          club_id?: string
          created_at?: string
          id?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_officials_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_club_officials_club_id"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_club_officials_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fk_club_officials_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "fk_club_officials_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_club_officials_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      club_teams: {
        Row: {
          club_id: string
          created_at: string | null
          id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string | null
          id?: string
          team_id: string
        }
        Update: {
          club_id?: string
          created_at?: string | null
          id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_teams_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          created_at: string | null
          id: string
          logo_url: string | null
          name: string
          nation: string | null
          reference_number: string | null
          serial_number: string | null
          subscription_type: string | null
          updated_at: string | null
          user_group_tier: Database["public"]["Enums"]["user_group_tier"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          logo_url?: string | null
          name: string
          nation?: string | null
          reference_number?: string | null
          serial_number?: string | null
          subscription_type?: string | null
          updated_at?: string | null
          user_group_tier?: Database["public"]["Enums"]["user_group_tier"]
        }
        Update: {
          created_at?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          nation?: string | null
          reference_number?: string | null
          serial_number?: string | null
          subscription_type?: string | null
          updated_at?: string | null
          user_group_tier?: Database["public"]["Enums"]["user_group_tier"]
        }
        Relationships: []
      }
      coaching_badges: {
        Row: {
          badge_level: string | null
          badge_name: string
          certificate_number: string | null
          created_at: string | null
          expiry_date: string | null
          id: string
          issued_date: string | null
          issuing_authority: string | null
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          badge_level?: string | null
          badge_name: string
          certificate_number?: string | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          issued_date?: string | null
          issuing_authority?: string | null
          staff_id: string
        }
        Update: {
          badge_level?: string | null
          badge_name?: string
          certificate_number?: string | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          issued_date?: string | null
          issuing_authority?: string | null
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_badges_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "team_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      coaching_courses: {
        Row: {
          certificate_number: string | null
          completion_date: string | null
          course_name: string
          course_type: string | null
          created_at: string | null
          id: string
          issuing_authority: string | null
          staff_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_number?: string | null
          completion_date?: string | null
          course_name: string
          course_type?: string | null
          created_at?: string | null
          id?: string
          issuing_authority?: string | null
          staff_id: string
        }
        Update: {
          certificate_number?: string | null
          completion_date?: string | null
          course_name?: string
          course_type?: string | null
          created_at?: string | null
          id?: string
          issuing_authority?: string | null
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_courses_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "team_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      device_tokens: {
        Row: {
          app_id: string | null
          created_at: string
          device_name: string | null
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_id?: string | null
          created_at?: string
          device_name?: string | null
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          app_id?: string | null
          created_at?: string
          device_name?: string | null
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      drill_media: {
        Row: {
          created_at: string | null
          drill_id: string | null
          file_name: string
          file_size: number | null
          file_type: string
          file_url: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          drill_id?: string | null
          file_name: string
          file_size?: number | null
          file_type: string
          file_url: string
          id?: string
        }
        Update: {
          created_at?: string | null
          drill_id?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string
          file_url?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drill_media_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "drills"
            referencedColumns: ["id"]
          },
        ]
      }
      drill_subgroup_players: {
        Row: {
          created_at: string | null
          drill_subgroup_id: string | null
          id: string
          player_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          drill_subgroup_id?: string | null
          id?: string
          player_id?: string | null
        }
        Update: {
          created_at?: string | null
          drill_subgroup_id?: string | null
          id?: string
          player_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drill_subgroup_players_drill_subgroup_id_fkey"
            columns: ["drill_subgroup_id"]
            isOneToOne: false
            referencedRelation: "drill_subgroups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drill_subgroup_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      drill_subgroups: {
        Row: {
          coach_id: string | null
          created_at: string | null
          id: string
          subgroup_name: string
          training_session_drill_id: string | null
        }
        ComputedFields: never
        Insert: {
          coach_id?: string | null
          created_at?: string | null
          id?: string
          subgroup_name: string
          training_session_drill_id?: string | null
        }
        Update: {
          coach_id?: string | null
          created_at?: string | null
          id?: string
          subgroup_name?: string
          training_session_drill_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drill_subgroups_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "drill_subgroups_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "drill_subgroups_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drill_subgroups_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "drill_subgroups_training_session_drill_id_fkey"
            columns: ["training_session_drill_id"]
            isOneToOne: false
            referencedRelation: "training_session_drills"
            referencedColumns: ["id"]
          },
        ]
      }
      drill_tag_assignments: {
        Row: {
          drill_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          drill_id: string
          tag_id: string
        }
        Update: {
          drill_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drill_tag_assignments_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "drills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drill_tag_assignments_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "drill_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      drill_tags: {
        Row: {
          color: string | null
          created_at: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      drills: {
        Row: {
          age_group: string | null
          archived_at: string | null
          board: Json | null
          coach_tips: string[] | null
          created_at: string | null
          created_by: string | null
          description: string | null
          difficulty_level: string | null
          duration_minutes: number | null
          equipment: string[] | null
          external_url: string | null
          how_to_play: string | null
          id: string
          is_public: boolean | null
          name: string
          player_tips: string[] | null
          practice_design: string | null
          source: string | null
          team_id: string | null
          updated_at: string | null
          variations: string[] | null
        }
        ComputedFields: never
        Insert: {
          age_group?: string | null
          archived_at?: string | null
          board?: Json | null
          coach_tips?: string[] | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          difficulty_level?: string | null
          duration_minutes?: number | null
          equipment?: string[] | null
          external_url?: string | null
          how_to_play?: string | null
          id?: string
          is_public?: boolean | null
          name: string
          player_tips?: string[] | null
          practice_design?: string | null
          source?: string | null
          team_id?: string | null
          updated_at?: string | null
          variations?: string[] | null
        }
        Update: {
          age_group?: string | null
          archived_at?: string | null
          board?: Json | null
          coach_tips?: string[] | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          difficulty_level?: string | null
          duration_minutes?: number | null
          equipment?: string[] | null
          external_url?: string | null
          how_to_play?: string | null
          id?: string
          is_public?: boolean | null
          name?: string
          player_tips?: string[] | null
          practice_design?: string | null
          source?: string | null
          team_id?: string | null
          updated_at?: string | null
          variations?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "drills_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drills_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "drills_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendees: {
        Row: {
          attendee_type: string
          created_at: string
          event_id: string
          id: string
          responded_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attendee_type: string
          created_at?: string
          event_id: string
          id?: string
          responded_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attendee_type?: string
          created_at?: string
          event_id?: string
          id?: string
          responded_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      event_availability: {
        Row: {
          created_at: string
          event_id: string
          id: string
          last_updated_by: string | null
          notification_sent_at: string | null
          player_id: string | null
          responded_at: string | null
          role: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          last_updated_by?: string | null
          notification_sent_at?: string | null
          player_id?: string | null
          responded_at?: string | null
          role: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          last_updated_by?: string | null
          notification_sent_at?: string | null
          player_id?: string | null
          responded_at?: string | null
          role?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_availability_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_availability_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      event_invitations: {
        Row: {
          created_at: string
          event_id: string
          id: string
          invitee_type: string
          player_id: string | null
          staff_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          invitee_type: string
          player_id?: string | null
          staff_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          invitee_type?: string
          player_id?: string | null
          staff_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_invitations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invitations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invitations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "team_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      event_player_stats: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_captain: boolean
          is_substitute: boolean
          minutes_played: number
          performance_category_id: string | null
          period_number: number
          player_id: string
          position: string | null
          substitution_time: number | null
          team_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_captain?: boolean
          is_substitute?: boolean
          minutes_played?: number
          performance_category_id?: string | null
          period_number?: number
          player_id: string
          position?: string | null
          substitution_time?: number | null
          team_number?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_captain?: boolean
          is_substitute?: boolean
          minutes_played?: number
          performance_category_id?: string | null
          period_number?: number
          player_id?: string
          position?: string | null
          substitution_time?: number | null
          team_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_player_stats_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      event_selections: {
        Row: {
          captain_id: string | null
          created_at: string
          duration_minutes: number
          event_id: string
          formation: string
          id: string
          kit_selection: Json | null
          minutes_played: Json | null
          performance_category: string | null
          performance_category_id: string | null
          period_number: number
          player_positions: NonNullable<Json>
          staff_selection: Json | null
          substitute_players: Json | null
          substitutes: NonNullable<Json>
          team_id: string
          team_number: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          captain_id?: string | null
          created_at?: string
          duration_minutes?: number
          event_id: string
          formation: string
          id?: string
          kit_selection?: Json | null
          minutes_played?: Json | null
          performance_category?: string | null
          performance_category_id?: string | null
          period_number?: number
          player_positions?: NonNullable<Json>
          staff_selection?: Json | null
          substitute_players?: Json | null
          substitutes?: NonNullable<Json>
          team_id: string
          team_number?: number | null
          updated_at?: string
        }
        Update: {
          captain_id?: string | null
          created_at?: string
          duration_minutes?: number
          event_id?: string
          formation?: string
          id?: string
          kit_selection?: Json | null
          minutes_played?: Json | null
          performance_category?: string | null
          performance_category_id?: string | null
          period_number?: number
          player_positions?: NonNullable<Json>
          staff_selection?: Json | null
          substitute_players?: Json | null
          substitutes?: NonNullable<Json>
          team_id?: string
          team_number?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_selections_captain_id_fkey"
            columns: ["captain_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_selections_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_selections_performance_category_id_fkey"
            columns: ["performance_category_id"]
            isOneToOne: false
            referencedRelation: "performance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_selections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_selections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "event_selections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      event_staff_notes: {
        Row: {
          event_id: string
          notes: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          notes?: string
          updated_at?: string
        }
        Update: {
          event_id?: string
          notes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_staff_notes_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_tactics: {
        Row: {
          against: string | null
          board: Json
          created_at: string
          created_by: string | null
          event_id: string
          game_format: string | null
          id: string
          jobs: Json
          message: string
          name: string
          place: number
          shape: string | null
          shared: boolean
          ready: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          against?: string | null
          board: Json
          created_at?: string
          created_by?: string | null
          event_id: string
          game_format?: string | null
          id?: string
          jobs?: Json
          message?: string
          name: string
          place?: number
          shape?: string | null
          shared?: boolean
          ready?: string | null
          updated_at?: string
        }
        Update: {
          against?: string | null
          board?: Json
          created_at?: string
          created_by?: string | null
          event_id?: string
          game_format?: string | null
          id?: string
          jobs?: Json
          message?: string
          name?: string
          place?: number
          shape?: string | null
          shared?: boolean
          ready?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_tactics_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_teams: {
        Row: {
          created_at: string
          event_id: string
          id: string
          meeting_time: string | null
          start_time: string | null
          team_id: string
          team_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          meeting_time?: string | null
          start_time?: string | null
          team_id: string
          team_number?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          meeting_time?: string | null
          start_time?: string | null
          team_id?: string
          team_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_teams_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          coach_notes: string | null
          cost: string | null
          created_at: string
          date: string
          description: string | null
          end_time: string | null
          event_type: string
          facility_booking_id: string | null
          facility_id: string | null
          game_duration: number | null
          game_format: string | null
          id: string
          is_home: boolean | null
          is_recurring: boolean | null
          kit_selection: string | null
          latitude: number | null
          lineup_shared: boolean | null
          location: string | null
          longitude: number | null
          match_timer_is_running: boolean
          match_timer_paused_elapsed_seconds: number
          match_timer_started_at: string | null
          meeting_time: string | null
          notes: string | null
          opponent: string | null
          pay_link: string | null
          player_of_match_id: string | null
          raise_target: number | null
          raise_total: number | null
          raising_for: string | null
          recurrence_day_of_week: number | null
          recurrence_end_date: string | null
          recurrence_occurrences: number | null
          recurrence_pattern: string | null
          recurring_group_id: string | null
          scores: Json | null
          staff_notes: string | null
          start_time: string | null
          tactics_from: string
          team_id: string
          teams: Json | null
          title: string
          total_minutes: number | null
          training_notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coach_notes?: string | null
          cost?: string | null
          created_at?: string
          date: string
          description?: string | null
          end_time?: string | null
          event_type: string
          facility_booking_id?: string | null
          facility_id?: string | null
          game_duration?: number | null
          game_format?: string | null
          id?: string
          is_home?: boolean | null
          is_recurring?: boolean | null
          kit_selection?: string | null
          latitude?: number | null
          lineup_shared?: boolean | null
          location?: string | null
          longitude?: number | null
          match_timer_is_running?: boolean
          match_timer_paused_elapsed_seconds?: number
          match_timer_started_at?: string | null
          meeting_time?: string | null
          notes?: string | null
          opponent?: string | null
          pay_link?: string | null
          player_of_match_id?: string | null
          raise_target?: number | null
          raise_total?: number | null
          raising_for?: string | null
          recurrence_day_of_week?: number | null
          recurrence_end_date?: string | null
          recurrence_occurrences?: number | null
          recurrence_pattern?: string | null
          recurring_group_id?: string | null
          scores?: Json | null
          staff_notes?: string | null
          start_time?: string | null
          tactics_from?: string
          team_id: string
          teams?: Json | null
          title: string
          total_minutes?: number | null
          training_notes?: string | null
          updated_at?: string
        }
        Update: {
          coach_notes?: string | null
          cost?: string | null
          created_at?: string
          date?: string
          description?: string | null
          end_time?: string | null
          event_type?: string
          facility_booking_id?: string | null
          facility_id?: string | null
          game_duration?: number | null
          game_format?: string | null
          id?: string
          is_home?: boolean | null
          is_recurring?: boolean | null
          kit_selection?: string | null
          latitude?: number | null
          lineup_shared?: boolean | null
          location?: string | null
          longitude?: number | null
          match_timer_is_running?: boolean
          match_timer_paused_elapsed_seconds?: number
          match_timer_started_at?: string | null
          meeting_time?: string | null
          notes?: string | null
          opponent?: string | null
          pay_link?: string | null
          player_of_match_id?: string | null
          raise_target?: number | null
          raise_total?: number | null
          raising_for?: string | null
          recurrence_day_of_week?: number | null
          recurrence_end_date?: string | null
          recurrence_occurrences?: number | null
          recurrence_pattern?: string | null
          recurring_group_id?: string | null
          scores?: Json | null
          staff_notes?: string | null
          start_time?: string | null
          tactics_from?: string
          team_id?: string
          teams?: Json | null
          title?: string
          total_minutes?: number | null
          training_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_facility_booking_id_fkey"
            columns: ["facility_booking_id"]
            isOneToOne: false
            referencedRelation: "facility_availability"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_player_of_match_id_fkey"
            columns: ["player_of_match_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      facilities: {
        Row: {
          bookable_units: string
          club_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bookable_units?: string
          club_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          bookable_units?: string
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facilities_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_availability: {
        Row: {
          booked_by_team_id: string | null
          created_at: string
          date: string
          end_time: string
          event_type: string | null
          facility_id: string
          id: string
          is_available: boolean
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booked_by_team_id?: string | null
          created_at?: string
          date: string
          end_time: string
          event_type?: string | null
          facility_id: string
          id?: string
          is_available?: boolean
          start_time: string
          updated_at?: string
        }
        Update: {
          booked_by_team_id?: string | null
          created_at?: string
          date?: string
          end_time?: string
          event_type?: string | null
          facility_id?: string
          id?: string
          is_available?: boolean
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_availability_booked_by_team_id_fkey"
            columns: ["booked_by_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facility_availability_booked_by_team_id_fkey"
            columns: ["booked_by_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "facility_availability_booked_by_team_id_fkey"
            columns: ["booked_by_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facility_availability_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      fitness_benchmark: {
        Row: {
          bio_age: number
          id: string
          p10: number
          p25: number
          p50: number
          p75: number
          p90: number
          test_name: string
        }
        ComputedFields: never
        Insert: {
          bio_age: number
          id?: string
          p10: number
          p25: number
          p50: number
          p75: number
          p90: number
          test_name: string
        }
        Update: {
          bio_age?: number
          id?: string
          p10?: number
          p25?: number
          p50?: number
          p75?: number
          p90?: number
          test_name?: string
        }
        Relationships: []
      }
      fitness_test_result: {
        Row: {
          bio_age: number | null
          created_at: string
          id: string
          notes: string | null
          percentile: number | null
          player_id: string
          test_date: string
          test_name: string
          unit: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          bio_age?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          percentile?: number | null
          player_id: string
          test_date: string
          test_name: string
          unit?: string | null
          value: number
        }
        Update: {
          bio_age?: number | null
          created_at?: string
          id?: string
          notes?: string | null
          percentile?: number | null
          player_id?: string
          test_date?: string
          test_name?: string
          unit?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "fitness_test_result_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_performance_correlations: {
        Row: {
          confidence_level: number | null
          correlation_scores: NonNullable<Json>
          created_at: string
          id: string
          improvement_areas: string[] | null
          match_performance_data: NonNullable<Json>
          player_id: string
          training_metrics: NonNullable<Json>
          training_period_end: string
          training_period_start: string
        }
        ComputedFields: never
        Insert: {
          confidence_level?: number | null
          correlation_scores?: NonNullable<Json>
          created_at?: string
          id?: string
          improvement_areas?: string[] | null
          match_performance_data?: NonNullable<Json>
          player_id: string
          training_metrics?: NonNullable<Json>
          training_period_end: string
          training_period_start: string
        }
        Update: {
          confidence_level?: number | null
          correlation_scores?: NonNullable<Json>
          created_at?: string
          id?: string
          improvement_areas?: string[] | null
          match_performance_data?: NonNullable<Json>
          player_id?: string
          training_metrics?: NonNullable<Json>
          training_period_end?: string
          training_period_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "individual_performance_correlations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_plan_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          coach_notes: string | null
          created_at: string
          id: string
          plan_id: string
          player_feedback: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          coach_notes?: string | null
          created_at?: string
          id?: string
          plan_id: string
          player_feedback?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          coach_notes?: string | null
          created_at?: string
          id?: string
          plan_id?: string
          player_feedback?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "individual_plan_assignments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "individual_training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_progress_milestones: {
        Row: {
          achieved_at: string | null
          created_at: string
          current_value: number | null
          id: string
          milestone_name: string
          notes: string | null
          plan_id: string
          target_value: number | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          created_at?: string
          current_value?: number | null
          id?: string
          milestone_name: string
          notes?: string | null
          plan_id: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          current_value?: number | null
          id?: string
          milestone_name?: string
          notes?: string | null
          plan_id?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "individual_progress_milestones_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "individual_training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_session_completions: {
        Row: {
          actual_duration_minutes: number | null
          completed: boolean
          completed_date: string
          created_at: string
          drill_results: NonNullable<Json>
          id: string
          notes: string | null
          player_id: string
          rpe: number | null
          session_id: string
          updated_at: string
          video_evidence_urls: string[]
        }
        ComputedFields: never
        Insert: {
          actual_duration_minutes?: number | null
          completed?: boolean
          completed_date?: string
          created_at?: string
          drill_results?: NonNullable<Json>
          id?: string
          notes?: string | null
          player_id: string
          rpe?: number | null
          session_id: string
          updated_at?: string
          video_evidence_urls?: string[]
        }
        Update: {
          actual_duration_minutes?: number | null
          completed?: boolean
          completed_date?: string
          created_at?: string
          drill_results?: NonNullable<Json>
          id?: string
          notes?: string | null
          player_id?: string
          rpe?: number | null
          session_id?: string
          updated_at?: string
          video_evidence_urls?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "individual_session_completions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_session_completions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "individual_training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_session_drills: {
        Row: {
          created_at: string
          custom_drill_description: string | null
          custom_drill_name: string | null
          drill_id: string | null
          id: string
          notes: string | null
          progression_level: number
          sequence_order: number
          session_id: string
          target_duration_minutes: number | null
          target_metrics: NonNullable<Json>
          target_repetitions: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_drill_description?: string | null
          custom_drill_name?: string | null
          drill_id?: string | null
          id?: string
          notes?: string | null
          progression_level?: number
          sequence_order?: number
          session_id: string
          target_duration_minutes?: number | null
          target_metrics?: NonNullable<Json>
          target_repetitions?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          custom_drill_description?: string | null
          custom_drill_name?: string | null
          drill_id?: string | null
          id?: string
          notes?: string | null
          progression_level?: number
          sequence_order?: number
          session_id?: string
          target_duration_minutes?: number | null
          target_metrics?: NonNullable<Json>
          target_repetitions?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "individual_session_drills_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "drills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_session_drills_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "individual_training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_training_analytics: {
        Row: {
          analytics_period_end: string
          analytics_period_start: string
          average_session_duration: number | null
          coach_rating: number | null
          completion_rate: number | null
          created_at: string
          focus_area_progress: NonNullable<Json>
          id: string
          improvement_metrics: NonNullable<Json>
          milestones_achieved: number | null
          plan_id: string | null
          player_id: string
          recommendations_applied: number | null
          self_assessment: NonNullable<Json>
          total_sessions_completed: number
          total_sessions_planned: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analytics_period_end: string
          analytics_period_start: string
          average_session_duration?: number | null
          coach_rating?: number | null
          completion_rate?: number | null
          created_at?: string
          focus_area_progress?: NonNullable<Json>
          id?: string
          improvement_metrics?: NonNullable<Json>
          milestones_achieved?: number | null
          plan_id?: string | null
          player_id: string
          recommendations_applied?: number | null
          self_assessment?: NonNullable<Json>
          total_sessions_completed?: number
          total_sessions_planned?: number
          updated_at?: string
        }
        Update: {
          analytics_period_end?: string
          analytics_period_start?: string
          average_session_duration?: number | null
          coach_rating?: number | null
          completion_rate?: number | null
          created_at?: string
          focus_area_progress?: NonNullable<Json>
          id?: string
          improvement_metrics?: NonNullable<Json>
          milestones_achieved?: number | null
          plan_id?: string | null
          player_id?: string
          recommendations_applied?: number | null
          self_assessment?: NonNullable<Json>
          total_sessions_completed?: number
          total_sessions_planned?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "individual_training_analytics_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "individual_training_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_training_analytics_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_training_plans: {
        Row: {
          accountability: NonNullable<Json>
          coach_id: string | null
          created_at: string
          created_by: string | null
          end_date: string
          focus_areas: string[] | null
          id: string
          is_group_plan: boolean | null
          objective_text: string | null
          plan_type: string
          player_id: string
          start_date: string
          status: string
          title: string
          updated_at: string
          visibility: string
          weekly_sessions: number | null
        }
        ComputedFields: never
        Insert: {
          accountability?: NonNullable<Json>
          coach_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date: string
          focus_areas?: string[] | null
          id?: string
          is_group_plan?: boolean | null
          objective_text?: string | null
          plan_type?: string
          player_id: string
          start_date: string
          status?: string
          title: string
          updated_at?: string
          visibility?: string
          weekly_sessions?: number | null
        }
        Update: {
          accountability?: NonNullable<Json>
          coach_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string
          focus_areas?: string[] | null
          id?: string
          is_group_plan?: boolean | null
          objective_text?: string | null
          plan_type?: string
          player_id?: string
          start_date?: string
          status?: string
          title?: string
          updated_at?: string
          visibility?: string
          weekly_sessions?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "individual_training_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "individual_training_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "individual_training_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "individual_training_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "individual_training_plans_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      individual_training_sessions: {
        Row: {
          cooldown_drill_ids: string[]
          created_at: string
          day_of_week: number | null
          description: string | null
          id: string
          intensity: number
          location: string
          plan_id: string
          planned_date: string | null
          planned_time: string | null
          session_order: number | null
          target_duration_minutes: number | null
          title: string
          updated_at: string
          warmup_drill_ids: string[]
        }
        ComputedFields: never
        Insert: {
          cooldown_drill_ids?: string[]
          created_at?: string
          day_of_week?: number | null
          description?: string | null
          id?: string
          intensity?: number
          location?: string
          plan_id: string
          planned_date?: string | null
          planned_time?: string | null
          session_order?: number | null
          target_duration_minutes?: number | null
          title: string
          updated_at?: string
          warmup_drill_ids?: string[]
        }
        Update: {
          cooldown_drill_ids?: string[]
          created_at?: string
          day_of_week?: number | null
          description?: string | null
          id?: string
          intensity?: number
          location?: string
          plan_id?: string
          planned_date?: string | null
          planned_time?: string | null
          session_order?: number | null
          target_duration_minutes?: number | null
          title?: string
          updated_at?: string
          warmup_drill_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "individual_training_sessions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "individual_training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      injury_record: {
        Row: {
          body_part: string
          created_at: string
          id: string
          injury_date: string
          injury_type: string
          look_again_on: string | null
          notes: string | null
          player_id: string
          resolved_at: string | null
          rtp_phase: number
          severity: string
          symptom_free_since: string | null
        }
        ComputedFields: never
        Insert: {
          body_part: string
          created_at?: string
          id?: string
          injury_date: string
          injury_type: string
          look_again_on?: string | null
          notes?: string | null
          player_id: string
          resolved_at?: string | null
          rtp_phase?: number
          severity?: string
          symptom_free_since?: string | null
        }
        Update: {
          body_part?: string
          created_at?: string
          id?: string
          injury_date?: string
          injury_type?: string
          look_again_on?: string | null
          notes?: string | null
          player_id?: string
          resolved_at?: string | null
          rtp_phase?: number
          severity?: string
          symptom_free_since?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "injury_record_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      joined_child_records: {
        Row: {
          child_id: string
          joined_at: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          joined_at?: string
          player_id: string
        }
        Update: {
          child_id?: string
          joined_at?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "joined_child_records_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "joined_children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "joined_child_records_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      joined_children: {
        Row: {
          agreed_at: string | null
          agreed_by_name: string | null
          created_at: string
          id: string
          shares_time: boolean
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string | null
          agreed_by_name?: string | null
          created_at?: string
          id?: string
          shares_time?: boolean
        }
        Update: {
          agreed_at?: string | null
          agreed_by_name?: string | null
          created_at?: string
          id?: string
          shares_time?: boolean
        }
        Relationships: []
      }
      kit_items: {
        Row: {
          category: string
          created_at: string | null
          id: string
          name: string
          size_category: string
          team_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          id?: string
          name: string
          size_category: string
          team_id: string
          updated_at?: string | null
        }
        Update: {
          category?: string
          created_at?: string | null
          id?: string
          name?: string
          size_category?: string
          team_id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      match_events: {
        Row: {
          created_at: string | null
          created_by: string | null
          event_id: string
          event_type: string
          id: string
          minute: number | null
          notes: string | null
          period_number: number | null
          player_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          event_id: string
          event_type: string
          id?: string
          minute?: number | null
          notes?: string | null
          period_number?: number | null
          player_id: string
          team_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          event_id?: string
          event_type?: string
          id?: string
          minute?: number | null
          notes?: string | null
          period_number?: number | null
          player_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_videos: {
        Row: {
          added_by_name: string
          created_at: string
          event_id: string | null
          families: boolean
          id: string
          keep_until: string
          kind: string
          needs_check: boolean
          other_team_told: boolean
          starts_at_seconds: number | null
          team_id: string
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          added_by_name: string
          created_at?: string
          event_id?: string | null
          families?: boolean
          id?: string
          keep_until: string
          kind: string
          needs_check?: boolean
          other_team_told?: boolean
          starts_at_seconds?: number | null
          team_id: string
          title: string
          url: string
        }
        Update: {
          added_by_name?: string
          created_at?: string
          event_id?: string | null
          families?: boolean
          id?: string
          keep_until?: string
          kind?: string
          needs_check?: boolean
          other_team_told?: boolean
          starts_at_seconds?: number | null
          team_id?: string
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_videos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_videos_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_videos_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "match_videos_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      maturation_record: {
        Row: {
          bio_age_estimate: number
          created_at: string
          id: string
          method: string | null
          notes: string | null
          player_id: string
          recorded_date: string
        }
        ComputedFields: never
        Insert: {
          bio_age_estimate: number
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          player_id: string
          recorded_date: string
        }
        Update: {
          bio_age_estimate?: number
          created_at?: string
          id?: string
          method?: string | null
          notes?: string | null
          player_id?: string
          recorded_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "maturation_record_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          created_at: string
          deep_link_token: string | null
          delivered_at: string | null
          event_id: string | null
          id: string
          metadata: Json | null
          method: string
          notification_category: string | null
          notification_type: string
          opened_at: string | null
          quick_actions: Json | null
          scheduled_notification_id: string | null
          sent_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deep_link_token?: string | null
          delivered_at?: string | null
          event_id?: string | null
          id?: string
          metadata?: Json | null
          method: string
          notification_category?: string | null
          notification_type: string
          opened_at?: string | null
          quick_actions?: Json | null
          scheduled_notification_id?: string | null
          sent_at?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deep_link_token?: string | null
          delivered_at?: string | null
          event_id?: string | null
          id?: string
          metadata?: Json | null
          method?: string
          notification_category?: string | null
          notification_type?: string
          opened_at?: string | null
          quick_actions?: Json | null
          scheduled_notification_id?: string | null
          sent_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_scheduled_notification_id_fkey"
            columns: ["scheduled_notification_id"]
            isOneToOne: false
            referencedRelation: "scheduled_notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preference: {
        Row: {
          deadline_alerts: boolean
          eppp_alerts: boolean
          injury_alerts: boolean
          updated_at: string
          user_id: string
          weekly_summary: boolean
        }
        ComputedFields: never
        Insert: {
          deadline_alerts?: boolean
          eppp_alerts?: boolean
          injury_alerts?: boolean
          updated_at?: string
          user_id: string
          weekly_summary?: boolean
        }
        Update: {
          deadline_alerts?: boolean
          eppp_alerts?: boolean
          injury_alerts?: boolean
          updated_at?: string
          user_id?: string
          weekly_summary?: boolean
        }
        Relationships: []
      }
      parents: {
        Row: {
          created_at: string | null
          email: string
          id: string
          link_code: string
          name: string
          phone: string | null
          player_id: string | null
          subscription_status: string | null
          subscription_type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          id?: string
          link_code?: string
          name: string
          phone?: string | null
          player_id?: string | null
          subscription_status?: string | null
          subscription_type?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          id?: string
          link_code?: string
          name?: string
          phone?: string | null
          player_id?: string | null
          subscription_status?: string | null
          subscription_type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          team_id: string
          updated_at: string
          year_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          team_id: string
          updated_at?: string
          year_group_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          team_id?: string
          updated_at?: string
          year_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_categories_year_group_id_fkey"
            columns: ["year_group_id"]
            isOneToOne: false
            referencedRelation: "year_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      play_styles: {
        Row: {
          category: string
          created_at: string | null
          created_by: string | null
          icon_emoji: string | null
          icon_image_url: string | null
          icon_type: string | null
          id: string
          is_active: boolean | null
          label: string
          updated_at: string | null
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          created_by?: string | null
          icon_emoji?: string | null
          icon_image_url?: string | null
          icon_type?: string | null
          id?: string
          is_active?: boolean | null
          label: string
          updated_at?: string | null
          updated_by?: string | null
          value: string
        }
        Update: {
          category?: string
          created_at?: string | null
          created_by?: string | null
          icon_emoji?: string | null
          icon_image_url?: string | null
          icon_type?: string | null
          id?: string
          is_active?: boolean | null
          label?: string
          updated_at?: string | null
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      player_attribute_history: {
        Row: {
          attribute_group: string
          attribute_name: string
          created_at: string | null
          id: string
          player_id: string | null
          recorded_by: string
          recorded_date: string
          value: number
        }
        ComputedFields: never
        Insert: {
          attribute_group: string
          attribute_name: string
          created_at?: string | null
          id?: string
          player_id?: string | null
          recorded_by: string
          recorded_date?: string
          value: number
        }
        Update: {
          attribute_group?: string
          attribute_name?: string
          created_at?: string | null
          id?: string
          player_id?: string | null
          recorded_by?: string
          recorded_date?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_attribute_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_codes: {
        Row: {
          linking_code: string | null
          parent_linking_code: string | null
          parent_linking_code_expires_at: string | null
          player_id: string
        }
        ComputedFields: never
        Insert: {
          linking_code?: string | null
          parent_linking_code?: string | null
          parent_linking_code_expires_at?: string | null
          player_id: string
        }
        Update: {
          linking_code?: string | null
          parent_linking_code?: string | null
          parent_linking_code_expires_at?: string | null
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_codes_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_joining: {
        Row: {
          contact_one_name: string | null
          contact_one_phone: string | null
          contact_one_who: string | null
          contact_two_name: string | null
          contact_two_phone: string | null
          contact_two_who: string | null
          contacts_at: string | null
          details_at: string | null
          details_wrong: string | null
          dietary: string | null
          health_at: string | null
          kit_at: string | null
          player_id: string
          reminded_at: string | null
          treatment_ok: boolean | null
          updated_at: string
          updated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          contact_one_name?: string | null
          contact_one_phone?: string | null
          contact_one_who?: string | null
          contact_two_name?: string | null
          contact_two_phone?: string | null
          contact_two_who?: string | null
          contacts_at?: string | null
          details_at?: string | null
          details_wrong?: string | null
          dietary?: string | null
          health_at?: string | null
          kit_at?: string | null
          player_id: string
          reminded_at?: string | null
          treatment_ok?: boolean | null
          updated_at?: string
          updated_by_name?: string | null
        }
        Update: {
          contact_one_name?: string | null
          contact_one_phone?: string | null
          contact_one_who?: string | null
          contact_two_name?: string | null
          contact_two_phone?: string | null
          contact_two_who?: string | null
          contacts_at?: string | null
          details_at?: string | null
          details_wrong?: string | null
          dietary?: string | null
          health_at?: string | null
          kit_at?: string | null
          player_id?: string
          reminded_at?: string | null
          treatment_ok?: boolean | null
          updated_at?: string
          updated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_joining_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_medical: {
        Row: {
          conditions: string | null
          player_id: string
          treatment: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conditions?: string | null
          player_id: string
          treatment?: string | null
          updated_at?: string
        }
        Update: {
          conditions?: string | null
          player_id?: string
          treatment?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_medical_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_permission_log: {
        Row: {
          agrees: boolean
          answered_at: string
          answered_by_name: string
          id: number
          kind: string
          player_id: string
          wording: string
        }
        ComputedFields: never
        Insert: {
          agrees: boolean
          answered_at?: string
          answered_by_name: string
          id?: never
          kind: string
          player_id: string
          wording: string
        }
        Update: {
          agrees?: boolean
          answered_at?: string
          answered_by_name?: string
          id?: never
          kind?: string
          player_id?: string
          wording?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_permission_log_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_permissions: {
        Row: {
          agrees: boolean
          answered_at: string
          answered_by_name: string
          child_asked: boolean
          kind: string
          player_id: string
          user_id: string
          wording: string
        }
        ComputedFields: never
        Insert: {
          agrees: boolean
          answered_at?: string
          answered_by_name: string
          child_asked?: boolean
          kind: string
          player_id: string
          user_id: string
          wording?: string
        }
        Update: {
          agrees?: boolean
          answered_at?: string
          answered_by_name?: string
          child_asked?: boolean
          kind?: string
          player_id?: string
          user_id?: string
          wording?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_permissions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_transfers: {
        Row: {
          accepted_by: string | null
          created_at: string | null
          data_transfer_options: Json | null
          from_team_id: string | null
          id: string
          player_id: string | null
          requested_by: string
          status: string | null
          to_team_id: string | null
          transfer_date: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          created_at?: string | null
          data_transfer_options?: Json | null
          from_team_id?: string | null
          id?: string
          player_id?: string | null
          requested_by: string
          status?: string | null
          to_team_id?: string | null
          transfer_date?: string
          updated_at?: string | null
        }
        Update: {
          accepted_by?: string | null
          created_at?: string | null
          data_transfer_options?: Json | null
          from_team_id?: string | null
          id?: string
          player_id?: string | null
          requested_by?: string
          status?: string | null
          to_team_id?: string | null
          transfer_date?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_transfers_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_transfers_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_transfers_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_transfers_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_transfers_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_transfers_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "player_transfers_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          attributes: Json | null
          availability: string
          card_design_id: string | null
          comments: Json | null
          created_at: string
          date_of_birth: string
          fun_stats: Json | null
          id: string
          kit_sizes: Json | null
          leave_comments: string | null
          leave_date: string | null
          linking_code: string | null
          log_token: string | null
          match_stats: Json | null
          medical_conditions: string | null
          medical_treatment: string | null
          name: string
          objectives: Json | null
          parent_id: string | null
          parent_linking_code: string | null
          parent_linking_code_expires_at: string | null
          performance_category_id: string | null
          performance_summary: Json | null
          photo_url: string | null
          play_style: string | null
          squad_number: number
          status: string | null
          subscription_status: string | null
          subscription_type: string | null
          team_id: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attributes?: Json | null
          availability?: string
          card_design_id?: string | null
          comments?: Json | null
          created_at?: string
          date_of_birth: string
          fun_stats?: Json | null
          id?: string
          kit_sizes?: Json | null
          leave_comments?: string | null
          leave_date?: string | null
          linking_code?: string | null
          log_token?: string | null
          match_stats?: Json | null
          medical_conditions?: string | null
          medical_treatment?: string | null
          name: string
          objectives?: Json | null
          parent_id?: string | null
          parent_linking_code?: string | null
          parent_linking_code_expires_at?: string | null
          performance_category_id?: string | null
          performance_summary?: Json | null
          photo_url?: string | null
          play_style?: string | null
          squad_number: number
          status?: string | null
          subscription_status?: string | null
          subscription_type?: string | null
          team_id: string
          type: string
          updated_at?: string
        }
        Update: {
          attributes?: Json | null
          availability?: string
          card_design_id?: string | null
          comments?: Json | null
          created_at?: string
          date_of_birth?: string
          fun_stats?: Json | null
          id?: string
          kit_sizes?: Json | null
          leave_comments?: string | null
          leave_date?: string | null
          linking_code?: string | null
          log_token?: string | null
          match_stats?: Json | null
          medical_conditions?: string | null
          medical_treatment?: string | null
          name?: string
          objectives?: Json | null
          parent_id?: string | null
          parent_linking_code?: string | null
          parent_linking_code_expires_at?: string | null
          performance_category_id?: string | null
          performance_summary?: Json | null
          photo_url?: string | null
          play_style?: string | null
          squad_number?: number
          status?: string | null
          subscription_status?: string | null
          subscription_type?: string | null
          team_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_performance_category_id_fkey"
            columns: ["performance_category_id"]
            isOneToOne: false
            referencedRelation: "performance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      position_abbreviations: {
        Row: {
          abbreviation: string
          created_at: string
          display_order: number
          game_format: string
          id: string
          position_group: string
          position_name: string
        }
        ComputedFields: never
        Insert: {
          abbreviation: string
          created_at?: string
          display_order?: number
          game_format: string
          id?: string
          position_group: string
          position_name: string
        }
        Update: {
          abbreviation?: string
          created_at?: string
          display_order?: number
          game_format?: string
          id?: string
          position_group?: string
          position_name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          coaching_badges: Json | null
          created_at: string | null
          email: string | null
          fa_id: string | null
          id: string
          name: string | null
          notification_preferences: Json | null
          phone: string | null
          push_token: string | null
          roles: string[] | null
          updated_at: string | null
          user_group_tier: Database["public"]["Enums"]["user_group_tier"] | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          coaching_badges?: Json | null
          created_at?: string | null
          email?: string | null
          fa_id?: string | null
          id: string
          name?: string | null
          notification_preferences?: Json | null
          phone?: string | null
          push_token?: string | null
          roles?: string[] | null
          updated_at?: string | null
          user_group_tier?:
            | Database["public"]["Enums"]["user_group_tier"]
            | null
        }
        Update: {
          avatar_url?: string | null
          coaching_badges?: Json | null
          created_at?: string | null
          email?: string | null
          fa_id?: string | null
          id?: string
          name?: string | null
          notification_preferences?: Json | null
          phone?: string | null
          push_token?: string | null
          roles?: string[] | null
          updated_at?: string | null
          user_group_tier?:
            | Database["public"]["Enums"]["user_group_tier"]
            | null
        }
        Relationships: []
      }
      rate_limit_violations: {
        Row: {
          action_type: string
          blocked_until: string | null
          created_at: string
          id: string
          ip_address: unknown
          user_id: string | null
          violation_count: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          blocked_until?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          user_id?: string | null
          violation_count?: number
          window_start?: string
        }
        Update: {
          action_type?: string
          blocked_until?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          user_id?: string | null
          violation_count?: number
          window_start?: string
        }
        Relationships: []
      }
      rate_limiting_config: {
        Row: {
          action_type: string
          block_duration_minutes: number
          created_at: string | null
          id: string
          max_attempts: number
          window_minutes: number
        }
        ComputedFields: never
        Insert: {
          action_type: string
          block_duration_minutes?: number
          created_at?: string | null
          id?: string
          max_attempts?: number
          window_minutes?: number
        }
        Update: {
          action_type?: string
          block_duration_minutes?: number
          created_at?: string | null
          id?: string
          max_attempts?: number
          window_minutes?: number
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          action: string
          attempt_count: number | null
          blocked_until: string | null
          created_at: string | null
          id: string
          ip_address: unknown
          user_id: string | null
          window_start: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          attempt_count?: number | null
          blocked_until?: string | null
          created_at?: string | null
          id?: string
          ip_address?: unknown
          user_id?: string | null
          window_start?: string | null
        }
        Update: {
          action?: string
          attempt_count?: number | null
          blocked_until?: string | null
          created_at?: string | null
          id?: string
          ip_address?: unknown
          user_id?: string | null
          window_start?: string | null
        }
        Relationships: []
      }
      recovery_days: {
        Row: {
          day: string
          done: string
          injury_id: string
          note: string | null
          pain: number
          written_at: string
          written_by_name: string
        }
        ComputedFields: never
        Insert: {
          day: string
          done: string
          injury_id: string
          note?: string | null
          pain: number
          written_at?: string
          written_by_name: string
        }
        Update: {
          day?: string
          done?: string
          injury_id?: string
          note?: string | null
          pain?: number
          written_at?: string
          written_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_days_injury_id_fkey"
            columns: ["injury_id"]
            isOneToOne: false
            referencedRelation: "injury_record"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_exercises: {
        Row: {
          created_at: string
          ended_at: string | null
          how: string | null
          id: string
          injury_id: string
          link: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          how?: string | null
          id?: string
          injury_id: string
          link?: string | null
          name: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          how?: string | null
          id?: string
          injury_id?: string
          link?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_exercises_injury_id_fkey"
            columns: ["injury_id"]
            isOneToOne: false
            referencedRelation: "injury_record"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_plans: {
        Row: {
          aim: string | null
          contact_name: string | null
          contact_phone: string | null
          injury_id: string
          next_on: string | null
          next_place: string | null
          next_time: string | null
          shared_at: string | null
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aim?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          injury_id: string
          next_on?: string | null
          next_place?: string | null
          next_time?: string | null
          shared_at?: string | null
          summary: string
          updated_at?: string
        }
        Update: {
          aim?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          injury_id?: string
          next_on?: string | null
          next_place?: string | null
          next_time?: string | null
          shared_at?: string | null
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recovery_plans_injury_id_fkey"
            columns: ["injury_id"]
            isOneToOne: true
            referencedRelation: "injury_record"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_notifications: {
        Row: {
          created_at: string
          event_id: string
          id: string
          notification_data: NonNullable<Json>
          notification_type: string
          scheduled_time: string
          sent_at: string | null
          status: string
          target_users: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          notification_data?: NonNullable<Json>
          notification_type: string
          scheduled_time: string
          sent_at?: string | null
          status?: string
          target_users?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          notification_data?: NonNullable<Json>
          notification_type?: string
          scheduled_time?: string
          sent_at?: string | null
          status?: string
          target_users?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      secure_notification_tokens: {
        Row: {
          action_type: string | null
          created_at: string
          event_id: string
          expires_at: string
          id: string
          token: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type?: string | null
          created_at?: string
          event_id: string
          expires_at?: string
          id?: string
          token: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          action_type?: string | null
          created_at?: string
          event_id?: string
          expires_at?: string
          id?: string
          token?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "secure_notification_tokens_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_logs: {
        Row: {
          action_type: string
          created_at: string
          id: string
          ip_address: unknown
          metadata: Json | null
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          risk_level: string
          table_name: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          risk_level?: string
          table_name?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          risk_level?: string
          table_name?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      session_care: {
        Row: {
          event_id: string
          headers_each: number | null
          updated_at: string
          updated_by_name: string
          warm_up: string | null
          warm_up_done: boolean
          warm_up_plan: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          headers_each?: number | null
          updated_at?: string
          updated_by_name?: string
          warm_up?: string | null
          warm_up_done?: boolean
          warm_up_plan?: string | null
        }
        Update: {
          event_id?: string
          headers_each?: number | null
          updated_at?: string
          updated_by_name?: string
          warm_up?: string | null
          warm_up_done?: boolean
          warm_up_plan?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_care_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_certifications: {
        Row: {
          awarded_by: string | null
          awarded_date: string
          certification_name: string
          certification_type: string
          club_id: string
          created_at: string
          expiry_date: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_by?: string | null
          awarded_date: string
          certification_name: string
          certification_type: string
          club_id: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          awarded_by?: string | null
          awarded_date?: string
          certification_name?: string
          certification_type?: string
          club_id?: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_certifications_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          notes: string | null
          requested_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          team_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name: string
          notes?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          team_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          notes?: string | null
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          team_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "staff_requests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tactics: {
        Row: {
          board: Json
          created_at: string
          created_by: string | null
          game_format: string | null
          id: string
          jobs: Json
          message: string
          name: string
          shape: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board: Json
          created_at?: string
          created_by?: string | null
          game_format?: string | null
          id?: string
          jobs?: Json
          message?: string
          name: string
          shape?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          board?: Json
          created_at?: string
          created_by?: string | null
          game_format?: string | null
          id?: string
          jobs?: Json
          message?: string
          name?: string
          shape?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tactics_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_clothing_sizes: {
        Row: {
          category: string
          created_at: string
          display_order: number
          id: string
          size_name: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          display_order?: number
          id?: string
          size_name: string
          team_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          display_order?: number
          id?: string
          size_name?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_coaching_insights: {
        Row: {
          action_required: boolean
          addressed_at: string | null
          coach_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          insight_data: NonNullable<Json>
          insight_type: string
          priority_level: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          action_required?: boolean
          addressed_at?: string | null
          coach_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          insight_data?: NonNullable<Json>
          insight_type: string
          priority_level?: string
          team_id: string
        }
        Update: {
          action_required?: boolean
          addressed_at?: string | null
          coach_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          insight_data?: NonNullable<Json>
          insight_type?: string
          priority_level?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_coaching_insights_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_coaching_insights_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_coaching_insights_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_code_usage: {
        Row: {
          code_used: string
          created_at: string | null
          id: string
          ip_address: string | null
          joined_at: string | null
          role_joined: string
          team_id: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code_used: string
          created_at?: string | null
          id?: string
          ip_address?: string | null
          joined_at?: string | null
          role_joined: string
          team_id: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          code_used?: string
          created_at?: string | null
          id?: string
          ip_address?: string | null
          joined_at?: string | null
          role_joined?: string
          team_id?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_code_usage_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_code_usage_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_code_usage_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_code_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "team_code_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "team_code_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_code_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      team_equipment: {
        Row: {
          condition: string
          created_at: string
          description: string | null
          id: string
          name: string
          quantity: number
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          condition?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          quantity?: number
          team_id: string
          updated_at?: string
        }
        Update: {
          condition?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          quantity?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_individual_training_overview: {
        Row: {
          analytics_summary: NonNullable<Json>
          coach_id: string | null
          created_at: string
          focus_areas_summary: NonNullable<Json>
          id: string
          last_updated: string
          team_goals: string[] | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          analytics_summary?: NonNullable<Json>
          coach_id?: string | null
          created_at?: string
          focus_areas_summary?: NonNullable<Json>
          id?: string
          last_updated?: string
          team_goals?: string[] | null
          team_id: string
        }
        Update: {
          analytics_summary?: NonNullable<Json>
          coach_id?: string | null
          created_at?: string
          focus_areas_summary?: NonNullable<Json>
          id?: string
          last_updated?: string
          team_goals?: string[] | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_individual_training_overview_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_individual_training_overview_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_individual_training_overview_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_kit_issues: {
        Row: {
          created_at: string
          date_issued: string
          id: string
          issued_by: string | null
          kit_item_id: string | null
          kit_item_name: string
          kit_size: string | null
          kit_type: string
          player_ids: NonNullable<Json>
          quantity: number
          staff_ids: Json | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_issued?: string
          id?: string
          issued_by?: string | null
          kit_item_id?: string | null
          kit_item_name: string
          kit_size?: string | null
          kit_type?: string
          player_ids?: NonNullable<Json>
          quantity?: number
          staff_ids?: Json | null
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_issued?: string
          id?: string
          issued_by?: string | null
          kit_item_id?: string | null
          kit_item_name?: string
          kit_size?: string | null
          kit_type?: string
          player_ids?: NonNullable<Json>
          quantity?: number
          staff_ids?: Json | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_kit_issues_kit_item_id_fkey"
            columns: ["kit_item_id"]
            isOneToOne: false
            referencedRelation: "team_kit_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_kit_issues_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_kit_issues_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_kit_issues_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_kit_items: {
        Row: {
          available_sizes: NonNullable<Json>
          category: string
          created_at: string
          id: string
          kit_type: string
          name: string
          size_category: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_sizes?: NonNullable<Json>
          category?: string
          created_at?: string
          id?: string
          kit_type?: string
          name: string
          size_category?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          available_sizes?: NonNullable<Json>
          category?: string
          created_at?: string
          id?: string
          kit_type?: string
          name?: string
          size_category?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_media_opened: {
        Row: {
          day: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          team_id: string
          user_id: string
        }
        Update: {
          day?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_media_opened_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_media_opened_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_media_opened_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_privacy_settings: {
        Row: {
          created_at: string
          hide_delete_button_from_parents: boolean | null
          hide_edit_button_from_parents: boolean | null
          hide_formation_from_parents: boolean
          hide_formation_from_players: boolean
          hide_gameday_from_parents: boolean
          hide_gameday_from_players: boolean
          hide_match_report_from_parents: boolean | null
          hide_setup_from_parents: boolean
          hide_setup_from_players: boolean
          hide_team_selection_from_parents: boolean | null
          id: string
          show_player_stats_to_parents: boolean
          show_player_stats_to_players: boolean
          show_scores_to_parents: boolean
          show_scores_to_players: boolean
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hide_delete_button_from_parents?: boolean | null
          hide_edit_button_from_parents?: boolean | null
          hide_formation_from_parents?: boolean
          hide_formation_from_players?: boolean
          hide_gameday_from_parents?: boolean
          hide_gameday_from_players?: boolean
          hide_match_report_from_parents?: boolean | null
          hide_setup_from_parents?: boolean
          hide_setup_from_players?: boolean
          hide_team_selection_from_parents?: boolean | null
          id?: string
          show_player_stats_to_parents?: boolean
          show_player_stats_to_players?: boolean
          show_scores_to_parents?: boolean
          show_scores_to_players?: boolean
          team_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          hide_delete_button_from_parents?: boolean | null
          hide_edit_button_from_parents?: boolean | null
          hide_formation_from_parents?: boolean
          hide_formation_from_players?: boolean
          hide_gameday_from_parents?: boolean
          hide_gameday_from_players?: boolean
          hide_match_report_from_parents?: boolean | null
          hide_setup_from_parents?: boolean
          hide_setup_from_players?: boolean
          hide_team_selection_from_parents?: boolean | null
          id?: string
          show_player_stats_to_parents?: boolean
          show_player_stats_to_players?: boolean
          show_scores_to_parents?: boolean
          show_scores_to_players?: boolean
          team_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_sharing: {
        Row: {
          clips: boolean
          distance: boolean
          full_matches: boolean
          speed: boolean
          sprints: boolean
          team_id: string
          under_eights: boolean
          updated_at: string
          updated_by_name: string | null
          who_shares: string
        }
        ComputedFields: never
        Insert: {
          clips?: boolean
          distance?: boolean
          full_matches?: boolean
          speed?: boolean
          sprints?: boolean
          team_id: string
          under_eights?: boolean
          updated_at?: string
          updated_by_name?: string | null
          who_shares?: string
        }
        Update: {
          clips?: boolean
          distance?: boolean
          full_matches?: boolean
          speed?: boolean
          sprints?: boolean
          team_id?: string
          under_eights?: boolean
          updated_at?: string
          updated_by_name?: string | null
          who_shares?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_sharing_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_sharing_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_sharing_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_squads: {
        Row: {
          added_at: string
          added_by: string | null
          availability_status: string
          created_at: string
          event_id: string | null
          id: string
          notes: string | null
          player_id: string
          squad_role: string
          team_id: string
          team_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          availability_status?: string
          created_at?: string
          event_id?: string | null
          id?: string
          notes?: string | null
          player_id: string
          squad_role?: string
          team_id: string
          team_number?: number
          updated_at?: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          availability_status?: string
          created_at?: string
          event_id?: string | null
          id?: string
          notes?: string | null
          player_id?: string
          squad_role?: string
          team_id?: string
          team_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_squads_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_squads_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_squads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_staff: {
        Row: {
          certificates: Json | null
          coaching_badges: Json | null
          created_at: string | null
          email: string
          id: string
          kit_sizes: Json | null
          linking_code: string | null
          name: string
          phone: string | null
          pvg_checked: boolean | null
          pvg_checked_at: string | null
          pvg_checked_by: string | null
          role: string
          team_id: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          certificates?: Json | null
          coaching_badges?: Json | null
          created_at?: string | null
          email: string
          id?: string
          kit_sizes?: Json | null
          linking_code?: string | null
          name: string
          phone?: string | null
          pvg_checked?: boolean | null
          pvg_checked_at?: string | null
          pvg_checked_by?: string | null
          role: string
          team_id: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          certificates?: Json | null
          coaching_badges?: Json | null
          created_at?: string | null
          email?: string
          id?: string
          kit_sizes?: Json | null
          linking_code?: string | null
          name?: string
          phone?: string | null
          pvg_checked?: boolean | null
          pvg_checked_at?: string | null
          pvg_checked_by?: string | null
          role?: string
          team_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_subscriptions: {
        Row: {
          billing_period: string | null
          created_at: string
          end_date: string | null
          id: string
          start_date: string
          status: string
          subscription_type: string
          team_id: string
          updated_at: string
          value_per_period: number | null
        }
        ComputedFields: never
        Insert: {
          billing_period?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          start_date: string
          status?: string
          subscription_type: string
          team_id: string
          updated_at?: string
          value_per_period?: number | null
        }
        Update: {
          billing_period?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          start_date?: string
          status?: string
          subscription_type?: string
          team_id?: string
          updated_at?: string
          value_per_period?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "team_subscriptions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_subscriptions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_subscriptions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_trip_counts: {
        Row: {
          counted_at: string
          counted_by_name: string
          expected: string[]
          id: string
          label: string
          present: string[]
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          counted_at?: string
          counted_by_name: string
          expected: string[]
          id?: string
          label: string
          present: string[]
          trip_id: string
        }
        Update: {
          counted_at?: string
          counted_by_name?: string
          expected?: string[]
          id?: string
          label?: string
          present?: string[]
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trip_counts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "team_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      team_trip_items: {
        Row: {
          day: string
          detail: string | null
          ends_at: string | null
          id: string
          kind: string
          place: string | null
          starts_at: string
          title: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          detail?: string | null
          ends_at?: string | null
          id?: string
          kind?: string
          place?: string | null
          starts_at: string
          title: string
          trip_id: string
        }
        Update: {
          day?: string
          detail?: string | null
          ends_at?: string | null
          id?: string
          kind?: string
          place?: string | null
          starts_at?: string
          title?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trip_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "team_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      team_trip_players: {
        Row: {
          player_id: string
          room: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          player_id: string
          room?: string | null
          trip_id: string
        }
        Update: {
          player_id?: string
          room?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trip_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_trip_players_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "team_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      team_trip_replies: {
        Row: {
          cleared_at: string | null
          contact_one_name: string | null
          contact_one_phone: string | null
          contact_two_name: string | null
          contact_two_phone: string | null
          dietary: string | null
          going: boolean
          medical: string | null
          passport_until: string | null
          player_id: string
          replied_at: string
          replied_by: string | null
          replied_by_name: string
          treatment_ok: boolean | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          contact_one_name?: string | null
          contact_one_phone?: string | null
          contact_two_name?: string | null
          contact_two_phone?: string | null
          dietary?: string | null
          going: boolean
          medical?: string | null
          passport_until?: string | null
          player_id: string
          replied_at?: string
          replied_by?: string | null
          replied_by_name: string
          treatment_ok?: boolean | null
          trip_id: string
        }
        Update: {
          cleared_at?: string | null
          contact_one_name?: string | null
          contact_one_phone?: string | null
          contact_two_name?: string | null
          contact_two_phone?: string | null
          dietary?: string | null
          going?: boolean
          medical?: string | null
          passport_until?: string | null
          player_id?: string
          replied_at?: string
          replied_by?: string | null
          replied_by_name?: string
          treatment_ok?: boolean | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trip_replies_trip_id_player_id_fkey"
            columns: ["trip_id", "player_id"]
            isOneToOne: true
            referencedRelation: "team_trip_players"
            referencedColumns: ["trip_id", "player_id"]
          },
        ]
      }
      team_trip_staff: {
        Row: {
          first_aider: boolean
          id: string
          job: string | null
          name: string
          phone: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          first_aider?: boolean
          id?: string
          job?: string | null
          name: string
          phone?: string | null
          trip_id: string
        }
        Update: {
          first_aider?: boolean
          id?: string
          job?: string | null
          name?: string
          phone?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trip_staff_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "team_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      team_trips: {
        Row: {
          abroad: boolean
          created_at: string
          destination: string
          ends_on: string
          home_contact_name: string | null
          home_contact_phone: string | null
          id: string
          info: string | null
          kit_list: string | null
          name: string
          officer_name: string | null
          officer_phone: string | null
          reply_by: string | null
          shared_at: string | null
          starts_on: string
          status: string
          stay_address: string | null
          stay_name: string | null
          stay_phone: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abroad?: boolean
          created_at?: string
          destination: string
          ends_on: string
          home_contact_name?: string | null
          home_contact_phone?: string | null
          id?: string
          info?: string | null
          kit_list?: string | null
          name: string
          officer_name?: string | null
          officer_phone?: string | null
          reply_by?: string | null
          shared_at?: string | null
          starts_on: string
          status?: string
          stay_address?: string | null
          stay_name?: string | null
          stay_phone?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          abroad?: boolean
          created_at?: string
          destination?: string
          ends_on?: string
          home_contact_name?: string | null
          home_contact_phone?: string | null
          id?: string
          info?: string | null
          kit_list?: string | null
          name?: string
          officer_name?: string | null
          officer_phone?: string | null
          reply_by?: string | null
          shared_at?: string | null
          starts_on?: string
          status?: string
          stay_address?: string | null
          stay_name?: string | null
          stay_phone?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_trips_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_trips_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_trips_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          age_group: string
          club_id: string | null
          created_at: string | null
          game_duration: number | null
          game_format: string
          header_display_type: string | null
          header_image_url: string | null
          home_latitude: number | null
          home_location: string | null
          home_longitude: number | null
          id: string
          kit_designs: Json | null
          kit_icons: Json | null
          logo_url: string | null
          manager_email: string | null
          manager_name: string | null
          manager_phone: string | null
          name: string
          name_display_option: string | null
          performance_categories: string[] | null
          player_attributes: Json | null
          player_cards: boolean
          season_end: string
          season_start: string
          subscription_type: string | null
          team_join_code: string | null
          team_join_code_expires_at: string | null
          updated_at: string | null
          year_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          age_group: string
          club_id?: string | null
          created_at?: string | null
          game_duration?: number | null
          game_format: string
          header_display_type?: string | null
          header_image_url?: string | null
          home_latitude?: number | null
          home_location?: string | null
          home_longitude?: number | null
          id?: string
          kit_designs?: Json | null
          kit_icons?: Json | null
          logo_url?: string | null
          manager_email?: string | null
          manager_name?: string | null
          manager_phone?: string | null
          name: string
          name_display_option?: string | null
          performance_categories?: string[] | null
          player_attributes?: Json | null
          player_cards?: boolean
          season_end: string
          season_start: string
          subscription_type?: string | null
          team_join_code?: string | null
          team_join_code_expires_at?: string | null
          updated_at?: string | null
          year_group_id?: string | null
        }
        Update: {
          age_group?: string
          club_id?: string | null
          created_at?: string | null
          game_duration?: number | null
          game_format?: string
          header_display_type?: string | null
          header_image_url?: string | null
          home_latitude?: number | null
          home_location?: string | null
          home_longitude?: number | null
          id?: string
          kit_designs?: Json | null
          kit_icons?: Json | null
          logo_url?: string | null
          manager_email?: string | null
          manager_name?: string | null
          manager_phone?: string | null
          name?: string
          name_display_option?: string | null
          performance_categories?: string[] | null
          player_attributes?: Json | null
          player_cards?: boolean
          season_end?: string
          season_start?: string
          subscription_type?: string | null
          team_join_code?: string | null
          team_join_code_expires_at?: string | null
          updated_at?: string | null
          year_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_teams_club_id"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_year_group_id_fkey"
            columns: ["year_group_id"]
            isOneToOne: false
            referencedRelation: "year_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_names: {
        Row: {
          outside_name: string
          player_id: string
          supplier: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          outside_name: string
          player_id: string
          supplier: string
          team_id: string
        }
        Update: {
          outside_name?: string
          player_id?: string
          supplier?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracker_names_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracker_names_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracker_names_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "tracker_names_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_numbers: {
        Row: {
          distance_m: number | null
          high_speed_m: number | null
          minutes: number | null
          player_id: string
          session_id: string
          sprint_m: number | null
          sprints: number | null
          top_speed_kmh: number | null
        }
        ComputedFields: never
        Insert: {
          distance_m?: number | null
          high_speed_m?: number | null
          minutes?: number | null
          player_id: string
          session_id: string
          sprint_m?: number | null
          sprints?: number | null
          top_speed_kmh?: number | null
        }
        Update: {
          distance_m?: number | null
          high_speed_m?: number | null
          minutes?: number | null
          player_id?: string
          session_id?: string
          sprint_m?: number | null
          sprints?: number | null
          top_speed_kmh?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tracker_numbers_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracker_numbers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "tracker_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      tracker_sessions: {
        Row: {
          day: string
          event_id: string | null
          from_connection: boolean
          id: string
          imported_at: string
          imported_by_name: string
          label: string
          shared_at: string | null
          shared_by_name: string | null
          supplier: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          event_id?: string | null
          from_connection?: boolean
          id?: string
          imported_at?: string
          imported_by_name: string
          label: string
          shared_at?: string | null
          shared_by_name?: string | null
          supplier: string
          team_id: string
        }
        Update: {
          day?: string
          event_id?: string | null
          from_connection?: boolean
          id?: string
          imported_at?: string
          imported_by_name?: string
          label?: string
          shared_at?: string | null
          shared_by_name?: string | null
          supplier?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracker_sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracker_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tracker_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "tracker_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      training_groups: {
        Row: {
          created_at: string | null
          group_name: string | null
          group_number: number
          id: string
          performance_category_id: string | null
          training_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          group_name?: string | null
          group_number: number
          id?: string
          performance_category_id?: string | null
          training_session_id?: string | null
        }
        Update: {
          created_at?: string | null
          group_name?: string | null
          group_number?: number
          id?: string
          performance_category_id?: string | null
          training_session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_groups_performance_category_id_fkey"
            columns: ["performance_category_id"]
            isOneToOne: false
            referencedRelation: "performance_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_groups_training_session_id_fkey"
            columns: ["training_session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_load: {
        Row: {
          accel_count: number | null
          acwr_at_time: number | null
          created_at: string
          distance_m: number | null
          duration_minutes: number
          gps_imported_at: string | null
          gps_source: string | null
          hsr_distance_m: number | null
          id: string
          load_au: number
          max_speed_kmh: number | null
          player_id: string
          player_load: number | null
          rpe: number
          session_date: string
          sprint_distance_m: number | null
        }
        ComputedFields: never
        Insert: {
          accel_count?: number | null
          acwr_at_time?: number | null
          created_at?: string
          distance_m?: number | null
          duration_minutes: number
          gps_imported_at?: string | null
          gps_source?: string | null
          hsr_distance_m?: number | null
          id?: string
          load_au: number
          max_speed_kmh?: number | null
          player_id: string
          player_load?: number | null
          rpe: number
          session_date: string
          sprint_distance_m?: number | null
        }
        Update: {
          accel_count?: number | null
          acwr_at_time?: number | null
          created_at?: string
          distance_m?: number | null
          duration_minutes?: number
          gps_imported_at?: string | null
          gps_source?: string | null
          hsr_distance_m?: number | null
          id?: string
          load_au?: number
          max_speed_kmh?: number | null
          player_id?: string
          player_load?: number | null
          rpe?: number
          session_date?: string
          sprint_distance_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "training_load_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      training_plan_players: {
        Row: {
          created_at: string | null
          id: string
          plan_id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          plan_id: string
          player_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          plan_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_plan_players_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "individual_training_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_plan_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      training_plan_templates: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          duration_weeks: number
          focus_areas: string[]
          id: string
          intensity_level: number
          is_public: boolean
          location_preference: string
          name: string
          tags: string[]
          team_id: string | null
          updated_at: string
          visibility: string
          weekly_sessions: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_weeks?: number
          focus_areas?: string[]
          id?: string
          intensity_level?: number
          is_public?: boolean
          location_preference?: string
          name: string
          tags?: string[]
          team_id?: string | null
          updated_at?: string
          visibility?: string
          weekly_sessions?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          duration_weeks?: number
          focus_areas?: string[]
          id?: string
          intensity_level?: number
          is_public?: boolean
          location_preference?: string
          name?: string
          tags?: string[]
          team_id?: string | null
          updated_at?: string
          visibility?: string
          weekly_sessions?: number
        }
        Relationships: []
      }
      training_session_drills: {
        Row: {
          actual_duration_minutes: number | null
          created_at: string | null
          custom_drill_description: string | null
          custom_drill_name: string | null
          drill_id: string | null
          duration_minutes: number
          id: string
          notes: string | null
          observed_notes: string | null
          sequence_order: number
          training_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_duration_minutes?: number | null
          created_at?: string | null
          custom_drill_description?: string | null
          custom_drill_name?: string | null
          drill_id?: string | null
          duration_minutes: number
          id?: string
          notes?: string | null
          observed_notes?: string | null
          sequence_order: number
          training_session_id?: string | null
        }
        Update: {
          actual_duration_minutes?: number | null
          created_at?: string | null
          custom_drill_description?: string | null
          custom_drill_name?: string | null
          drill_id?: string | null
          duration_minutes?: number
          id?: string
          notes?: string | null
          observed_notes?: string | null
          sequence_order?: number
          training_session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_session_drills_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "drills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_session_drills_training_session_id_fkey"
            columns: ["training_session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_session_equipment: {
        Row: {
          created_at: string | null
          custom_equipment_name: string | null
          equipment_id: string | null
          id: string
          notes: string | null
          quantity_needed: number | null
          training_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          custom_equipment_name?: string | null
          equipment_id?: string | null
          id?: string
          notes?: string | null
          quantity_needed?: number | null
          training_session_id?: string | null
        }
        Update: {
          created_at?: string | null
          custom_equipment_name?: string | null
          equipment_id?: string | null
          id?: string
          notes?: string | null
          quantity_needed?: number | null
          training_session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_session_equipment_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "team_equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_session_equipment_training_session_id_fkey"
            columns: ["training_session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sessions: {
        Row: {
          coach_reflection: string | null
          created_at: string | null
          event_id: string | null
          id: string
          session_intensity: string | null
          session_objectives: string | null
          session_rating: number | null
          team_id: string | null
          total_duration_minutes: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          coach_reflection?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          session_intensity?: string | null
          session_objectives?: string | null
          session_rating?: number | null
          team_id?: string | null
          total_duration_minutes?: number | null
          updated_at?: string | null
        }
        Update: {
          coach_reflection?: string | null
          created_at?: string | null
          event_id?: string | null
          id?: string
          session_intensity?: string | null
          session_objectives?: string | null
          session_rating?: number | null
          team_id?: string | null
          total_duration_minutes?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "training_sessions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      user_academies: {
        Row: {
          academy_id: string
          created_at: string
          ends_on: string | null
          id: string
          role: string
          team_ids: string[] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          academy_id: string
          created_at?: string
          ends_on?: string | null
          id?: string
          role: string
          team_ids?: string[] | null
          user_id: string
        }
        Update: {
          academy_id?: string
          created_at?: string
          ends_on?: string | null
          id?: string
          role?: string
          team_ids?: string[] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_academies_academy_id_fkey"
            columns: ["academy_id"]
            isOneToOne: false
            referencedRelation: "academies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_academies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_academies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "user_academies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_academies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_clubs: {
        Row: {
          club_id: string
          created_at: string | null
          id: string
          role: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string | null
          id?: string
          role: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string | null
          id?: string
          role?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_clubs_club_id"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_clubs_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fk_user_clubs_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "fk_user_clubs_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_clubs_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_clubs_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          club_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invitation_code: string
          invited_by: string | null
          name: string
          player_id: string | null
          role: string
          staff_id: string | null
          status: string
          team_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          club_id?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invitation_code?: string
          invited_by?: string | null
          name: string
          player_id?: string | null
          role: string
          staff_id?: string | null
          status?: string
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          club_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invitation_code?: string
          invited_by?: string | null
          name?: string
          player_id?: string | null
          role?: string
          staff_id?: string | null
          status?: string
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_invitations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_invitations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_invitations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "team_staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "user_invitations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      user_players: {
        Row: {
          created_at: string
          created_by: string | null
          creation_method: string | null
          id: string
          player_id: string
          relationship: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          creation_method?: string | null
          id?: string
          player_id: string
          relationship: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          creation_method?: string | null
          id?: string
          player_id?: string
          relationship?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sessions: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          ip_address: unknown
          is_admin_session: boolean | null
          last_activity: string | null
          session_token: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          ip_address?: unknown
          is_admin_session?: boolean | null
          last_activity?: string | null
          session_token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          ip_address?: unknown
          is_admin_session?: boolean | null
          last_activity?: string | null
          session_token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_staff: {
        Row: {
          created_at: string | null
          id: string
          relationship: string
          staff_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          relationship?: string
          staff_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          relationship?: string
          staff_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_staff_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "team_staff"
            referencedColumns: ["id"]
          },
        ]
      }
      user_teams: {
        Row: {
          created_at: string | null
          id: string
          role: string
          team_id: string
          through_academy: boolean
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: string
          team_id: string
          through_academy?: boolean
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: string
          team_id?: string
          through_academy?: boolean
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_teams_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "all_user_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fk_user_teams_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_player_team"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "fk_user_teams_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_teams_user_id"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      year_groups: {
        Row: {
          age_year: number | null
          club_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          playing_format: string | null
          soft_player_limit: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_year?: number | null
          club_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          playing_format?: string | null
          soft_player_limit?: number | null
          updated_at?: string
        }
        Update: {
          age_year?: number | null
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          playing_format?: string | null
          soft_player_limit?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "year_groups_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      all_user_roles: {
        Row: {
          email: string | null
          linked_player_id: string | null
          linked_player_name: string | null
          linked_player_team_id: string | null
          profile_name: string | null
          profile_roles: string[] | null
          staff_role: string | null
          staff_team_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "fk_user_teams_team_id"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["staff_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["staff_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["staff_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_players_player_id_fkey"
            columns: ["linked_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "user_teams_team_id_fkey"
            columns: ["linked_player_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      club_teams_detailed: {
        Row: {
          age_group: string | null
          club_id: string | null
          club_logo_url: string | null
          club_name: string | null
          created_at: string | null
          game_format: string | null
          id: string | null
          season_end: string | null
          season_start: string | null
          team_id: string | null
          team_logo_url: string | null
          team_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "club_teams_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "club_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_items_with_sizes: {
        Row: {
          available_size_ids: string[] | null
          available_size_names: string[] | null
          category: string | null
          id: string | null
          name: string | null
          size_category: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          available_size_ids?: never
          available_size_names?: never
          category?: string | null
          id?: string | null
          name?: string | null
          size_category?: string | null
          team_id?: string | null
        }
        Update: {
          available_size_ids?: never
          available_size_names?: never
          category?: string | null
          id?: string | null
          name?: string | null
          size_category?: string | null
          team_id?: string | null
        }
        Relationships: []
      }
      linked_teams: {
        Row: {
          age_group: string | null
          club_id: string | null
          club_logo_url: string | null
          club_name: string | null
          created_at: string | null
          game_format: string | null
          id: string | null
          kit_icons: Json | null
          logo_url: string | null
          manager_email: string | null
          manager_name: string | null
          manager_phone: string | null
          name: string | null
          performance_categories: string[] | null
          season_end: string | null
          season_start: string | null
          subscription_type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "fk_teams_club_id"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_player_team: {
        Row: {
          player_id: string | null
          player_name: string | null
          profile_id: string | null
          profile_name: string | null
          team_id: string | null
          team_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "linked_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_staff_roles"
            referencedColumns: ["team_id"]
          },
          {
            foreignKeyName: "team_staff_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      team_staff_roles: {
        Row: {
          created_at: string | null
          role: string | null
          staff_email: string | null
          staff_name: string | null
          team_id: string | null
          team_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      academy_ages: {
        Args: { p_academy: string }
        Returns: {
          age: number
          player_id: string
          quarter: number
        }[]
      }
      academy_availability: {
        Args: { p_academy: string }
        Returns: {
          look_again_on: string
          player_id: string
          stage: string
        }[]
      }
      academy_ball_time: {
        Args: { p_academy: string }
        Returns: {
          day: string
          kind: string
          minutes: number
          player_id: string
        }[]
      }
      academy_call_ups: {
        Args: { p_academy: string }
        Returns: {
          answer_note: string
          answered_by_name: string
          asked_at: string
          asked_by_name: string
          commitments: Json
          day: string
          event_id: string
          from_team: string
          id: string
          kind: string
          may_answer: boolean
          may_end: boolean
          name_display: string
          note: string
          opponent: string
          player_id: string
          player_name: string
          start_time: string
          status: string
          title: string
          to_team: string
          trip_id: string
        }[]
      }
      academy_checkins: {
        Args: { p_academy: string }
        Returns: {
          body: number
          day: string
          energy: number
          id: string
          mood: number
          player_id: string
          seen_at: string
          seen_by_name: string
          sleep: number
          talk_to: string
        }[]
      }
      academy_coached_squads: {
        Args: { p_academy: string }
        Returns: { age_group: string; team_id: string; team_name: string }[]
      }
      academy_family_care: { Args: { p_player: string }; Returns: Json }
      academy_family_growing: { Args: { p_player: string }; Returns: Json }
      academy_family_plan: { Args: { p_player: string }; Returns: Json }
      academy_fixtures: {
        Args: { p_academy: string; p_from: string; p_to: string }
        Returns: {
          age_group: string
          day: string
          end_time: string
          event_type: string
          going: number
          home: boolean
          id: string
          meet_time: string
          notes: string
          opponent: string
          place: string
          runs: boolean
          start_time: string
          team_id: string
          team_name: string
          title: string
          waiting: number
        }[]
      }
      academy_growth_list: {
        Args: { p_academy: string }
        Returns: {
          height_cm: number
          joint_pain: boolean
          measured_on: string
          player_id: string
          predicted_adult_cm: number
        }[]
      }
      academy_has: {
        Args: { p_player: string; p_switch: string }
        Returns: boolean
      }
      academy_level_known: {
        Args: { p_framework: string; p_level: string }
        Returns: boolean
      }
      academy_load: {
        Args: { p_academy: string }
        Returns: {
          player_id: string
          this_week: number
          usual_week: number
          weeks_logged: number
        }[]
      }
      academy_other_squads: {
        Args: { p_academy: string }
        Returns: {
          player_id: string
          team_id: string
          team_name: string
          until: string
        }[]
      }
      academy_pathway_list: {
        Args: { p_academy: string }
        Returns: {
          age_group: string
          coaches: string[]
          team_id: string
          team_name: string
          youngest: number
        }[]
      }
      academy_players: {
        Args: { p_academy: string }
        Returns: {
          availability: string
          change_until: string
          goalkeeper: boolean
          name_display: string
          photo_url: string
          player_id: string
          player_name: string
          squad_number: number
          team_id: string
          team_name: string
          training_change: string
        }[]
      }
      academy_playing_time: {
        Args: { p_academy: string; p_from: string }
        Returns: {
          matches: number
          minutes: number
          other_team_matches: number
          player_id: string
          positions: Json
          possible_minutes: number
          squad_matches: number
          squad_minutes: number
        }[]
      }
      academy_qualifications: {
        Args: { p_academy: string }
        Returns: {
          awarded_by: string
          got_on: string
          id: string
          kind: string
          person: string
          runs_out_on: string
          title: string
        }[]
      }
      academy_registers: {
        Args: { p_academy: string; p_from: string; p_to: string }
        Returns: {
          came: number
          event_id: string
          listed: number
          minutes: number
        }[]
      }
      academy_report: {
        Args: { p_academy: string; p_from: string; p_to: string }
        Returns: Json
      }
      academy_rulebook: {
        Args: { p_academy: string }
        Returns: {
          academy_consent: boolean
          background_check: string
          case_system: string | null
          club_first: string
          early_last: number
          framework: string
          league_confirms_trial: boolean
          level_label: string | null
          levels: NonNullable<Json>
          name: string
          nation: string
          notice_days: number
          play_down_by: string | null
          play_down_opens: number[] | null
          recruitment_ready: boolean
          school_notice: boolean
          scout_with_league: boolean
          season: string
          source: string | null
          standards_from: string | null
          talent_ok: string[]
          travel_older_minutes: number | null
          travel_young_minutes: number | null
          trial_extra_weeks: number | null
          trial_match_free_age: string | null
          trial_matches_counted: boolean
          trial_weeks: number | null
          trialists_a_match: string | null
          visit_notice: string
          visit_notice_hours: number | null
          year_starts: number
        }
        SetofOptions: {
          from: "*"
          to: "academy_rulebooks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      academy_scout_list: {
        Args: { p_academy: string }
        Returns: {
          appraisal_on: string
          area: string
          background_on: string
          card_ends_on: string
          cleared: boolean
          code_on: string
          league_on: string
          person_name: string
          references_on: string
          talent_id: string
          user_id: string
          wellbeing_on: string
        }[]
      }
      academy_staff: {
        Args: { p_academy: string }
        Returns: {
          coaches: boolean
          person_name: string
          roles: string[]
          user_id: string
        }[]
      }
      academy_staff_check_list: {
        Args: { p_academy: string }
        Returns: {
          background_again_on: string
          background_on: string
          coaches: boolean
          first_aid_until: string
          licence: string
          licence_until: string
          person_name: string
          policy_on: string
          references_on: string
          roles: string[]
          updated_at: string
          updated_by_name: string
          user_id: string
          wellbeing_on: string
        }[]
      }
      academy_staff_list: {
        Args: { p_academy: string }
        Returns: {
          email: string
          jobs: Json
          person_name: string
          phone: string
          photo_url: string
          roles: Json
          user_id: string
        }[]
      }
      academy_teams: {
        Args: { p_academy: string }
        Returns: {
          age_group: string
          game_format: string
          join_code: string
          manages: boolean
          next_event: Json
          players: number
          runs: boolean
          staff: Json
          team_id: string
          team_name: string
        }[]
      }
      academy_tests: {
        Args: { p_academy: string }
        Returns: {
          player_id: string
          test_date: string
          test_name: string
          unit: string
          value: number
        }[]
      }
      academy_training_topics: {
        Args: { p_academy: string; p_from: string; p_to: string }
        Returns: {
          day: string
          event_id: string
          start_time: string
          team_id: string
          title: string
          topics: string[]
        }[]
      }
      academy_weeks: {
        Args: { p_academy: string; p_from: string; p_to: string }
        Returns: {
          focus: string
          team_id: string
          topics: string[]
          updated_by_name: string
          week_on: string
        }[]
      }
      accept_invitation: { Args: { p_code: string }; Returns: undefined }
      add_academy_fixtures: {
        Args: { p_academy: string; p_rows: Json }
        Returns: Json
      }
      add_academy_person: {
        Args: {
          p_academy: string
          p_email: string
          p_role: string
          p_team_ids?: string[]
        }
        Returns: string
      }
      add_action: {
        Args: {
          p_body: string
          p_due: string
          p_owner: string
          p_player: string
        }
        Returns: undefined
      }
      add_club_person_by_email: {
        Args: {
          p_club_id: string
          p_email: string
          p_official: boolean
          p_role: string
        }
        Returns: string
      }
      add_my_profile_role: { Args: { p_role: string }; Returns: undefined }
      add_squad_players: {
        Args: { p_rows: Json; p_team: string }
        Returns: Json
      }
      adds_team_media: { Args: { p_team: string }; Returns: boolean }
      agree_to_checkins: {
        Args: { p_agree: boolean; p_player: string }
        Returns: undefined
      }
      answer_call_up: {
        Args: { p_agree: boolean; p_id: string; p_note?: string }
        Returns: undefined
      }
      answer_clip: {
        Args: { p_answer: string; p_clip: string }
        Returns: undefined
      }
      answer_permission: {
        Args: {
          p_agrees: boolean
          p_child_asked: boolean
          p_kind: string
          p_player: string
        }
        Returns: undefined
      }
      answer_review_invite: {
        Args: { p_coming: boolean; p_review: string }
        Returns: undefined
      }
      answer_trip: {
        Args: {
          p_contact_one_name?: string
          p_contact_one_phone?: string
          p_contact_two_name?: string
          p_contact_two_phone?: string
          p_dietary?: string
          p_going: boolean
          p_medical?: string
          p_passport_until?: string
          p_player: string
          p_treatment_ok?: boolean
          p_trip: string
        }
        Returns: undefined
      }
      answers_for_player: { Args: { p_player: string }; Returns: boolean }
      approve_food_guide: {
        Args: {
          p_guide: string
          p_name: string
          p_qualification: string
          p_read_at: string
        }
        Returns: undefined
      }
      asks_for_self: { Args: { p_user: string }; Returns: boolean }
      backup_event_selections: {
        Args: Record<PropertyKey, never>
        Returns: {
          backup_created_at: string
          backup_id: string
          captain_id: string
          duration_minutes: number
          event_id: string
          formation: string
          performance_category_id: string
          period_number: number
          player_positions: Json
          staff_selection: Json
          substitute_players: Json
          team_id: string
          team_number: number
        }[]
      }
      books_facility: {
        Args: { p_facility: string; p_team: string }
        Returns: boolean
      }
      calculate_event_score: { Args: { event_uuid: string }; Returns: Json }
      call_up: {
        Args: {
          p_event?: string
          p_note?: string
          p_player: string
          p_trip?: string
        }
        Returns: {
          id: string
          status: string
        }[]
      }
      call_up_choices: {
        Args: { p_event?: string; p_trip?: string }
        Returns: {
          also_available: boolean
          approval_missing: boolean
          availability: string
          commitments: Json
          goalkeeper: boolean
          name_display: string
          player_id: string
          player_name: string
          squad_number: number
          team_id: string
          team_name: string
          yours: boolean
        }[]
      }
      call_ups_for: {
        Args: { p_event?: string; p_trip?: string }
        Returns: {
          answer_note: string
          answered_by_name: string
          asked_by_name: string
          goalkeeper: boolean
          id: string
          medical: string
          name_display: string
          note: string
          player_id: string
          player_name: string
          squad_number: number
          status: string
          team_name: string
        }[]
      }
      can_manage_team_settings: {
        Args: { p_team_id: string }
        Returns: boolean
      }
      can_manage_team_staff: { Args: { p_team_id: string }; Returns: boolean }
      cancel_year_move: {
        Args: { p_move: string }
        Returns: undefined
      }
      cares_on_team_trips: { Args: { p_team: string }; Returns: boolean }
      change_year_move: {
        Args: { p_day: string; p_move: string }
        Returns: undefined
      }
      changes_own_training: { Args: { p_plan: string }; Returns: boolean }
      check_password_strength: { Args: { password: string }; Returns: boolean }
      check_rate_limit_enhanced: {
        Args: {
          p_action_type: string
          p_ip_address?: unknown
          p_user_id?: string
        }
        Returns: Json
      }
      claim_concern_alert: {
        Args: { p_concern: string; p_reporter: string }
        Returns: {
          academy_id: string
          email: string
        }[]
      }
      clean_and_regenerate_player_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_notification_tokens: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      clear_finished_trips: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      clear_old_care: { Args: Record<PropertyKey, never>; Returns: undefined }
      clear_old_growing: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      clear_old_media: { Args: Record<PropertyKey, never>; Returns: undefined }
      cleared_to_scout: { Args: { p_academy: string }; Returns: boolean }
      coaches_academy_player: { Args: { p_player: string }; Returns: boolean }
      coaches_academy_team: { Args: { p_team: string }; Returns: boolean }
      coaches_in_academy: { Args: { p_academy: string }; Returns: boolean }
      coaches_own_training: { Args: { p_plan: string }; Returns: boolean }
      coaches_player: { Args: { p_player: string }; Returns: boolean }
      concern_openings: {
        Args: { p_academy: string }
        Returns: {
          number: number
          opened_at: string
          opened_by_name: string
        }[]
      }
      confirm_year_move: {
        Args: { p_move: string }
        Returns: string
      }
      count_heads: {
        Args: { p_label: string; p_present: string[]; p_trip: string }
        Returns: string
      }
      create_academy: {
        Args: {
          p_club: string
          p_framework?: string
          p_level: string
          p_name: string
        }
        Returns: string
      }
      create_academy_team: {
        Args: {
          p_academy: string
          p_age_group: string
          p_game_format: string
          p_name: string
        }
        Returns: string
      }
      create_my_team: {
        Args: { p_age_group: string; p_game_format: string; p_name: string }
        Returns: {
          join_code: string
          team_id: string
        }[]
      }
      debug_player_positions: {
        Args: { p_player_id: string; p_player_name?: string }
        Returns: undefined
      }
      decide_year_move: {
        Args: {
          p_move: string
          p_players: string[]
          p_team?: string
          p_what: string
        }
        Returns: undefined
      }
      delete_expired_prospects: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      detach_account_references: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      end_call_up: {
        Args: { p_id: string }
        Returns: undefined
      }
      event_people: {
        Args: { p_events: string[]; p_user?: string }
        Returns: {
          event_id: string
          player_id: string
          user_id: string
        }[]
      }
      events_asking_me: {
        Args: { p_events: string[] }
        Returns: {
          event_id: string
          player_id: string
        }[]
      }
      find_invitation: {
        Args: { p_code: string }
        Returns: {
          club_name: string
          email: string
          name: string
          name_display_option: string
          player_name: string
          role: string
          state: string
          team_name: string
        }[]
      }
      finish_scout_visit: {
        Args: { p_summary: string; p_visit: string }
        Returns: undefined
      }
      follows_academy_team: {
        Args: { p_team: string }
        Returns: boolean
      }
      format_file_size: { Args: { size_bytes: number }; Returns: string }
      generate_club_join_code: {
        Args: { p_club_name: string; p_role_type: string }
        Returns: string
      }
      generate_club_serial: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_parent_linking_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_secure_invitation_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_secure_notification_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_team_join_code: { Args: { team_name: string }; Returns: string }
      get_academy_people: {
        Args: { p_academy: string }
        Returns: {
          ends_on: string
          membership_id: string
          person_email: string
          person_name: string
          role: string
          team_ids: string[]
        }[]
      }
      get_club_people: {
        Args: { p_club_id: string }
        Returns: {
          email: string
          id: string
          kind: string
          name: string
          role: string
          user_id: string
        }[]
      }
      get_consolidated_team_staff: {
        Args: { p_team_id: string }
        Returns: {
          email: string
          id: string
          is_linked: boolean
          name: string
          role: string
          source_type: string
          user_id: string
        }[]
      }
      get_current_user_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_team_by_join_code: {
        Args: { _code: string }
        Returns: {
          club_id: string
          club_name: string
          id: string
          logo_url: string
          name: string
          team_join_code: string
          team_join_code_expires_at: string
        }[]
      }
      get_user_event_roles: {
        Args: { p_event_id: string; p_user_id: string }
        Returns: {
          role: string
          source_id: string
          source_type: string
        }[]
      }
      give_view: {
        Args: { p_answers: Json; p_review: string; p_seen: string }
        Returns: undefined
      }
      has_academy_role: {
        Args: { p_academy: string; p_roles: string[]; p_team: string }
        Returns: boolean
      }
      has_role_for_player: {
        Args: { p_player: string; p_roles: string[] }
        Returns: boolean
      }
      heading_elsewhere: {
        Args: { p_event: string }
        Returns: {
          day: string
          player_id: string
        }[]
      }
      heads_academy_player: { Args: { p_player: string }; Returns: boolean }
      hears_player: {
        Args: { p_player: string; p_who: string }
        Returns: boolean
      }
      i_may_invite: {
        Args: { p_club: string; p_role: string; p_team: string }
        Returns: boolean
      }
      ask_tracker_signins: {
        Args: { p_agrees: boolean; p_backup: string; p_club: string; p_first: string }
        Returns: undefined
      }
      end_tracker_connection: {
        Args: { p_club: string; p_delete: boolean }
        Returns: undefined
      }
      keep_tracker_session: {
        Args: { p_event: string; p_label: string; p_session: string }
        Returns: string
      }
      keep_tracker_signin: {
        Args: { p_sealed: string; p_signin: string }
        Returns: undefined
      }
      leave_tracker_session: {
        Args: { p_session: string }
        Returns: undefined
      }
      my_tracker_signin: {
        Args: { p_club: string }
        Returns: string
      }
      my_tracker_signins: {
        Args: never
        Returns: {
          club_id: string
          club_name: string
          waiting: boolean
        }[]
      }
      open_tracker_connection: {
        Args: { p_club: string }
        Returns: Json
      }
      open_tracker_inbox: {
        Args: { p_team: string }
        Returns: Json
      }
      receive_tracker_people: {
        Args: { p_people: Json; p_team: string }
        Returns: undefined
      }
      receive_tracker_session: {
        Args: { p_session: Json; p_team: string }
        Returns: undefined
      }
      renew_tracker_signin: {
        Args: { p_sealed: string; p_signin: string; p_was: string }
        Returns: boolean
      }
      save_tracker_links: {
        Args: { p_club: string; p_links: Json; p_starts_on: string }
        Returns: undefined
      }
      save_tracker_people: {
        Args: { p_people: Json; p_team: string }
        Returns: undefined
      }
      start_tracker_check: {
        Args: { p_pressed: boolean; p_team: string }
        Returns: Json
      }
      tracker_signins_to_use: {
        Args: { p_club: string; p_team?: string }
        Returns: {
          sealed: string
          signin: string
        }[]
      }
      import_tracker: {
        Args: {
          p_day: string
          p_event: string
          p_label: string
          p_rows: Json
          p_supplier: string
          p_team: string
        }
        Returns: string
      }
      in_academy_club: {
        Args: { p_academy: string }
        Returns: boolean
      }
      invite_person: {
        Args: {
          p_club?: string
          p_email: string
          p_name: string
          p_player?: string
          p_role: string
          p_team?: string
        }
        Returns: {
          code: string
          id: string
        }[]
      }
      is_academy_head: { Args: { p_academy: string }; Returns: boolean }
      is_academy_member: {
        Args: { _academy_id: string; _roles?: string[] }
        Returns: boolean
      }
      is_academy_player: { Args: { p_player: string }; Returns: boolean }
      is_club_member: {
        Args: { club_uuid: string; required_roles?: string[] }
        Returns: boolean
      }
      is_club_member_secure: {
        Args: { club_uuid: string; required_roles?: string[] }
        Returns: boolean
      }
      is_global_admin:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { user_uuid: string }; Returns: boolean }
      is_global_admin_secure: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_linked_to_player: {
        Args: { player_uuid: string; user_uuid: string }
        Returns: boolean
      }
      is_me_in_academy: {
        Args: { p_academy: string; p_user: string }
        Returns: boolean
      }
      is_or_parents: { Args: { p_player: string }; Returns: boolean }
      is_player_club_admin: { Args: { p_player_id: string }; Returns: boolean }
      is_player_team_staff: { Args: { p_player_id: string }; Returns: boolean }
      is_team_member: {
        Args: { required_roles?: string[]; team_uuid: string }
        Returns: boolean
      }
      is_team_member_secure: {
        Args: { required_roles?: string[]; team_uuid: string }
        Returns: boolean
      }
      is_user_club_admin: {
        Args: { p_club_id: string; p_user_id: string }
        Returns: boolean
      }
      is_user_club_admin_secure: {
        Args: { p_club_id: string; p_user_id: string }
        Returns: boolean
      }
      is_wellbeing_officer: { Args: { p_academy: string }; Returns: boolean }
      join_child_records: {
        Args: { p_first: string; p_second: string }
        Returns: undefined
      }
      join_team_with_code: {
        Args: { p_as: string; p_code: string; p_team_code?: string }
        Returns: {
          pending: boolean
          player_id: string
          player_name: string
          team_id: string
          team_name: string
        }[]
      }
      keep_match_video: { Args: { p_id: string }; Returns: undefined }
      leads_academy: { Args: { p_academy: string }; Returns: boolean }
      likely_same_children: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_id: string
          second_id: string
        }[]
      }
      list_concerns: {
        Args: { p_academy: string }
        Returns: {
          comet_reference: string
          id: string
          number: number
          received_at: string
          received_by_name: string
          recorded_at: string
          reported_at: string
        }[]
      }
      list_trips: {
        Args: Record<PropertyKey, never>
        Returns: {
          destination: string
          ends_on: string
          id: string
          name: string
          runs: boolean
          starts_on: string
          status: string
          team_id: string
          team_name: string
          waiting: number
        }[]
      }
      log_mind_try: {
        Args: { p_day: string; p_focus: string; p_helped: string }
        Returns: undefined
      }
      log_recovery_day: {
        Args: {
          p_day: string
          p_done: string
          p_injury: string
          p_note?: string
          p_pain: number
        }
        Returns: undefined
      }
      log_security_event: {
        Args: { details?: Json; event_type: string; risk_level?: string }
        Returns: undefined
      }
      log_security_event_enhanced: {
        Args: {
          details?: Json
          event_type: string
          ip_address?: unknown
          risk_level?: string
          user_agent?: string
        }
        Returns: undefined
      }
      log_squad_training: {
        Args: {
          p_day: string
          p_minutes: number
          p_players: string[]
          p_team: string
        }
        Returns: number
      }
      manages_team_sharing: { Args: { p_team: string }; Returns: boolean }
      mark_concern_recorded: {
        Args: { p_comet_reference: string; p_concern: string }
        Returns: undefined
      }
      match_plan_level: { Args: { p_event: string }; Returns: number }
      match_team_names: {
        Args: { p_events: string[] }
        Returns: {
          category_name: string | null
          event_id: string
          performance_category_id: string | null
          team_number: number
        }[]
      }
      may_invite: {
        Args: { p_club: string; p_role: string; p_team: string; p_user: string }
        Returns: boolean
      }
      may_wear_tracker: { Args: { p_player: string }; Returns: boolean }
      measures_academy_player: { Args: { p_player: string }; Returns: boolean }
      media_teams: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_name: string
          team_id: string
          team_name: string
        }[]
      }
      my_call_up_events: {
        Args: never
        Returns: string[]
      }
      my_call_up_teams: {
        Args: never
        Returns: string[]
      }
      my_family_media: { Args: Record<PropertyKey, never>; Returns: Json }
      my_guest_players: {
        Args: never
        Returns: string[]
      }
      my_joined_children: {
        Args: Record<PropertyKey, never>
        Returns: {
          child_id: string
          may_change: boolean
          player_id: string
          shares_time: boolean
        }[]
      }
      my_name: { Args: Record<PropertyKey, never>; Returns: string }
      academy_joining: {
        Args: { p_academy: string }
        Returns: {
          linked: boolean
          may_open: boolean
          missing: string[]
          player_id: string
          player_name: string
          reminded_at: string
          team_id: string
          team_name: string
          to_check: string[]
          wrong: string
        }[]
      }
      follows_joining: { Args: { p_team: string }; Returns: boolean }
      joining_put_right: { Args: { p_player: string }; Returns: undefined }
      joining_reminded: { Args: { p_team: string }; Returns: undefined }
      my_joining: { Args: never; Returns: Json }
      my_qualifications: {
        Args: never
        Returns: {
          awarded_by: string
          got_on: string
          id: string
          kind: string
          runs_out_on: string
          title: string
        }[]
      }
      player_joining_card: { Args: { p_player: string }; Returns: Json }
      remove_my_qualification: { Args: { p_id: string }; Returns: boolean }
      save_joining: {
        Args: { p_answers?: Json; p_part: string; p_player: string }
        Returns: undefined
      }
      my_notices: {
        Args: never
        Returns: {
          academy_name: string
          agree: boolean
          agreed_at: string
          body: string
          id: string
          link: string
          read_at: string
          sent_at: string
          sent_by_name: string
          title: string
        }[]
      }
      my_other_squads: {
        Args: never
        Returns: {
          event_id: string
          player_id: string
          team_id: string
          team_name: string
          trip_id: string
          until: string
        }[]
      }
      my_trip_players: {
        Args: Record<PropertyKey, never>
        Returns: {
          going: boolean | null
          may_answer: boolean
          name: string
          player_id: string
          reply_by: string | null
          trip_id: string
        }[]
      }
      my_pathway_teams: {
        Args: never
        Returns: {
          academy_name: string
          team_id: string
          youngest: number
        }[]
      }
      notice_progress: {
        Args: { p_notice: string }
        Returns: {
          agreed: boolean
          key: string
          linked: boolean
          person_name: string
          read: boolean
          squad: string
        }[]
      }
      notices_sent: {
        Args: { p_academy: string }
        Returns: {
          agree: boolean
          agreed: number
          audience: string
          body: string
          id: string
          link: string
          people: number
          reached: number
          sent_at: string
          sent_by_name: string
          squads: string[]
          taken_down: boolean
          title: string
        }[]
      }
      open_club_media: { Args: { p_club: string }; Returns: Json }
      open_concern: {
        Args: { p_concern: string }
        Returns: {
          about: string
          body: string
          player_name: string
          reported_at: string
          reporter_name: string
        }[]
      }
      open_team_media: { Args: { p_team: string }; Returns: Json }
      open_trip: { Args: { p_trip: string }; Returns: Json }
      own_training_of: { Args: { p_session: string }; Returns: string }
      permission_state: {
        Args: { p_kind: string; p_player: string }
        Returns: string
      }
      plan_band_group: {
        Args: {
          p_academy: string
          p_day: string
          p_place: string
          p_players: string[]
          p_time: string
          p_title: string
        }
        Returns: string
      }
      plan_scout_visit: {
        Args: {
          p_academy: string
          p_age: string
          p_host: string
          p_kind: string
          p_opponent: string
          p_place: string
          p_players?: string[]
          p_scout: string
          p_starts: string
        }
        Returns: string
      }
      player_details: {
        Args: { p_players: string[] }
        Returns: {
          attributes: Json
          comments: Json
          date_of_birth: string
          leave_comments: string
          match_stats: Json
          objectives: Json
          performance_summary: Json
          player_id: string
        }[]
      }
      player_match_history: {
        Args: { p_player: string }
        Returns: {
          captain: boolean
          category_name: string | null
          day: string
          event_id: string
          event_type: string
          minutes: number
          opponent: string | null
          player_of_match: boolean
          position: string | null
          start_time: string | null
          substitute: boolean
        }[]
      }
      player_passport: { Args: { p_player: string }; Returns: Json }
      read_notice: {
        Args: { p_agree?: boolean; p_notice: string }
        Returns: undefined
      }
      read_year_move: {
        Args: { p_academy: string }
        Returns: Json
      }
      reads_school: { Args: { p_player: string }; Returns: boolean }
      regenerate_all_event_player_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      regenerate_player_stats_batch_safe: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reminder_people: {
        Args: { p_event: string }
        Returns: {
          user_id: string
        }[]
      }
      remove_exam: { Args: { p_exam: string }; Returns: undefined }
      remove_match_video: { Args: { p_id: string }; Returns: undefined }
      remove_practice: { Args: { p_practice: string }; Returns: undefined }
      remove_team_staff_member: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      remove_tracker: { Args: { p_session: string }; Returns: undefined }
      remove_unavailable_player_from_event: {
        Args: { p_event_id: string; p_player_id?: string; p_user_id: string }
        Returns: Json
      }
      report_concern: {
        Args: {
          p_about: string
          p_academy: string
          p_body: string
          p_player: string
        }
        Returns: string
      }
      review_views: { Args: { p_review: string }; Returns: Json }
      runs_aftercare: { Args: { p_academy: string }; Returns: boolean }
      runs_club_media: { Args: { p_club: string }; Returns: boolean }
      runs_event: { Args: { p_event: string }; Returns: boolean }
      runs_facility: { Args: { p_facility: string }; Returns: boolean }
      runs_player_team: { Args: { p_player: string }; Returns: boolean }
      runs_prospect: { Args: { p_prospect: string }; Returns: boolean }
      runs_session: { Args: { p_event: string }; Returns: boolean }
      runs_team: { Args: { p_team: string }; Returns: boolean }
      runs_team_as_administrator: {
        Args: { p_team: string }
        Returns: boolean
      }
      runs_team_trips: { Args: { p_team: string }; Returns: boolean }
      runs_trip: { Args: { p_trip: string }; Returns: boolean }
      runs_workshops: { Args: { p_academy: string }; Returns: boolean }
      safeguards_player: { Args: { p_player: string }; Returns: boolean }
      save_academy_scout: {
        Args: {
          p_academy: string
          p_appraisal: string
          p_area: string
          p_background: string
          p_card_ends: string
          p_code: string
          p_league: string
          p_references: string
          p_talent_id: string
          p_user: string
          p_wellbeing: string
        }
        Returns: undefined
      }
      save_academy_tests: {
        Args: { p_day: string; p_results: Json; p_test: string; p_unit: string }
        Returns: number
      }
      save_checkin: {
        Args: {
          p_body: number
          p_day: string
          p_energy: number
          p_mood: number
          p_player: string
          p_sleep: number
          p_talk_to?: string
        }
        Returns: undefined
      }
      answer_tracker_question: {
        Args: { p_answer: string; p_player: string; p_session: string }
        Returns: undefined
      }
      ask_tracker_question: {
        Args: { p_player: string; p_question: string; p_session: string }
        Returns: undefined
      }
      open_my_tracker_report: {
        Args: { p_player: string; p_session: string }
        Returns: Json
      }
      open_tracker_report: {
        Args: { p_session: string }
        Returns: Json
      }
      preview_family_report: {
        Args: { p_player: string; p_session: string }
        Returns: Json
      }
      save_tracker_detail: {
        Args: { p_detail: Json; p_session: string }
        Returns: undefined
      }
      start_tracker_detail: {
        Args: { p_again: boolean; p_session: string }
        Returns: Json
      }
      turn_tracker_part: {
        Args: { p_part: number; p_session: string }
        Returns: undefined
      }
      save_club_media: {
        Args: {
          p_club: string
          p_full_matches: boolean
          p_nation: string
          p_numbers: boolean
          p_positions?: boolean
          p_signed_by: string
          p_signed_on: string
          p_video: boolean
        }
        Returns: undefined
      }
      save_coach_plan: {
        Args: {
          p_academy: string
          p_review_on: string
          p_season: string
          p_support: string
          p_user: string
          p_working_on: string
        }
        Returns: undefined
      }
      save_exam: {
        Args: { p_from: string; p_player: string; p_to: string; p_what: string }
        Returns: undefined
      }
      save_match_video: {
        Args: {
          p_event: string
          p_families: boolean
          p_id: string
          p_kind: string
          p_starts_at: number
          p_team: string
          p_title: string
          p_told: boolean
          p_url: string
        }
        Returns: string
      }
      save_my_qualification: {
        Args: {
          p_awarded_by?: string
          p_got_on?: string
          p_id?: string
          p_kind: string
          p_runs_out_on?: string
          p_title: string
        }
        Returns: string
      }
      save_passport_summary: {
        Args: { p_player: string; p_summary: string }
        Returns: undefined
      }
      save_passport_words: {
        Args: {
          p_about: string
          p_foot: string
          p_likes: string
          p_player: string
        }
        Returns: undefined
      }
      save_practice: {
        Args: {
          p_day: string
          p_kind: string
          p_minutes: number
          p_player: string
          p_what?: string
        }
        Returns: undefined
      }
      save_review_voice: {
        Args: { p_body: string; p_review: string }
        Returns: undefined
      }
      save_session_register: {
        Args: { p_came: string[]; p_event: string; p_minutes: number; p_staff: string[]; p_why: Json }
        Returns: undefined
      }
      save_staff_checks: {
        Args: {
          p_academy: string
          p_background: string
          p_background_again: string
          p_first_aid_until: string
          p_licence: string
          p_licence_until: string
          p_policy: string
          p_references: string
          p_user: string
          p_wellbeing: string
        }
        Returns: undefined
      }
      save_team_sharing: {
        Args: {
          p_clips: boolean
          p_distance: boolean
          p_full_matches: boolean
          p_positions?: boolean
          p_speed: boolean
          p_sprints: boolean
          p_team: string
          p_under_eights: boolean
          p_who: string
        }
        Returns: undefined
      }
      save_week_plan: {
        Args: { p_focus: string; p_team: string; p_topics: string[]; p_week: string }
        Returns: undefined
      }
      save_workshop: {
        Args: {
          p_academy: string
          p_day: string
          p_led_by: string
          p_players: string[]
          p_title: string
        }
        Returns: undefined
      }
      saw_checkin: { Args: { p_checkin: string }; Returns: undefined }
      schedule_event_reminders: {
        Args: { p_event_id: string }
        Returns: undefined
      }
      scout_is_cleared: {
        Args: { p_academy: string; p_user: string }
        Returns: boolean
      }
      scouted_by_me: { Args: { p_prospect: string }; Returns: boolean }
      sees_own_training: { Args: { p_plan: string }; Returns: boolean }
      sees_player_medical: {
        Args: { p_player: string }
        Returns: boolean
      }
      sees_lineup: { Args: { p_event: string }; Returns: boolean }
      sees_session: { Args: { p_event: string }; Returns: boolean }
      sees_team_media: { Args: { p_team: string }; Returns: boolean }
      send_availability_notifications: {
        Args: { p_event_id: string }
        Returns: undefined
      }
      send_notice: {
        Args: { p_academy: string; p_agree: boolean; p_audience: string; p_body: string; p_link: string; p_squads: string[]; p_title: string }
        Returns: string
      }
      separate_child_record: { Args: { p_player: string }; Returns: undefined }
      session_attendance: {
        Args: { p_events: string[] }
        Returns: {
          came: boolean
          event_id: string
          player_id: string
        }[]
      }
      session_register: {
        Args: { p_event: string }
        Returns: Json
      }
      set_other_squad: {
        Args: {
          p_on: boolean
          p_player: string
          p_team: string
          p_until?: string
        }
        Returns: undefined
      }
      set_pathway_team: {
        Args: {
          p_academy: string
          p_on: boolean
          p_team: string
          p_youngest?: number
        }
        Returns: undefined
      }
      set_session_topics: {
        Args: { p_event: string; p_topics: string[] }
        Returns: undefined
      }
      set_team_staff_member: {
        Args: { p_role: string; p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      share_child_time: {
        Args: { p_player: string; p_share: boolean }
        Returns: undefined
      }
      share_tracker: {
        Args: { p_session: string; p_share: boolean }
        Returns: undefined
      }
      shared_records: {
        Args: { p_player: string }
        Returns: {
          player_id: string
        }[]
      }
      shares_team_media: { Args: { p_team: string }; Returns: boolean }
      sign_review_as_coach: {
        Args: {
          p_next_due?: string
          p_next_with_parent?: boolean
          p_review: string
        }
        Returns: undefined
      }
      sign_review_as_parent: { Args: { p_review: string }; Returns: undefined }
      split_team: {
        Args: {
          p_new_team_name: string
          p_player_ids_for_new_team: string[]
          p_source_team_id: string
        }
        Returns: string
      }
      squad_for: {
        Args: { p_event?: string; p_team: string }
        Returns: {
          from_team: string
          pickable: boolean
          player_id: string
        }[]
      }
      standardize_position_name: {
        Args: { input_position: string }
        Returns: string
      }
      start_aftercare: {
        Args: {
          p_contact_details: string
          p_contact_name: string
          p_left_on: string
          p_owner_name: string
          p_player: string
        }
        Returns: string
      }
      start_year_move: {
        Args: { p_academy: string }
        Returns: string
      }
      studies_academy_player: { Args: { p_player: string }; Returns: boolean }
      studies_academy_team: { Args: { p_team: string }; Returns: boolean }
      take_down_notice: {
        Args: { p_notice: string }
        Returns: undefined
      }
      take_due_notifications: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          event_id: string
          id: string
          notification_data: NonNullable<Json>
          notification_type: string
          scheduled_time: string
          sent_at: string | null
          status: string
          target_users: NonNullable<Json>
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "scheduled_notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      takes_checkins: { Args: { p_player: string }; Returns: boolean }
      team_media_club: {
        Args: { p_team: string }
        Returns: {
          assessment_signed_by: string | null
          assessment_signed_on: string | null
          club_id: string
          full_matches_ok: boolean
          numbers_on: boolean
          updated_at: string
          updated_by_name: string | null
          video_on: boolean
        }
        SetofOptions: {
          from: "*"
          to: "club_media"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      team_people: {
        Args: { p_teams: string[] }
        Returns: {
          person: string
          person_name: string
          roles: string[]
          team_id: string
        }[]
      }
      team_qualifications: {
        Args: { p_teams: string[] }
        Returns: {
          awarded_by: string
          got_on: string
          id: string
          kind: string
          person: string
          runs_out_on: string
          title: string
        }[]
      }
      training_drill_team: {
        Args: { p_session_drill: string }
        Returns: string
      }
      training_subgroup_team: { Args: { p_subgroup: string }; Returns: string }
      training_team: { Args: { p_session: string }; Returns: string }
      trains_mind: { Args: { p_player: string }; Returns: boolean }
      treats_academy_player: { Args: { p_player: string }; Returns: boolean }
      treats_injury: { Args: { p_injury: string }; Returns: boolean }
      trip_alert_people: {
        Args: { p_trip: string; p_waiting_only: boolean }
        Returns: {
          user_id: string
        }[]
      }
      trip_squad: {
        Args: { p_team: string; p_trip?: string }
        Returns: {
          player_id: string
          player_name: string
          squad_number: number
        }[]
      }
      trip_teams: {
        Args: Record<PropertyKey, never>
        Returns: {
          club_name: string
          team_id: string
          team_name: string
        }[]
      }
      undo_year_move: {
        Args: { p_move: string }
        Returns: undefined
      }
      update_all_completed_events_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      update_availability_status: {
        Args: {
          p_event_id: string
          p_role: string
          p_status: string
          p_user_id: string
        }
        Returns: undefined
      }
      update_event_player_stats: {
        Args: { event_uuid: string }
        Returns: undefined
      }
      update_player_match_stats: {
        Args: { player_uuid: string }
        Returns: undefined
      }
      update_single_player_stats: {
        Args: { player_uuid: string }
        Returns: undefined
      }
      user_is_global_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      uses_drill_library: { Args: Record<PropertyKey, never>; Returns: boolean }
      validate_authentication_input: {
        Args: { action_type?: string; email?: string; password?: string }
        Returns: Json
      }
      validate_invitation_data: {
        Args: {
          p_email: string
          p_role?: string
          p_team_name: string
          p_user_name: string
        }
        Returns: Json
      }
      validate_password_strength: {
        Args: { password: string }
        Returns: boolean
      }
      validate_password_strength_enhanced: {
        Args: { password: string; user_email?: string }
        Returns: Json
      }
      validate_session_security: {
        Args: {
          p_ip_address?: unknown
          p_user_agent?: string
          p_user_id: string
        }
        Returns: Json
      }
      validate_user_permissions: { Args: { p_user_id: string }; Returns: Json }
      validate_user_role_access: {
        Args: {
          p_required_role: string
          p_resource_id?: string
          p_resource_type?: string
          p_user_id: string
        }
        Returns: Json
      }
      verify_parent_linking_code: {
        Args: { code: string }
        Returns: {
          is_expired: boolean
          photo_url: string
          player_id: string
          player_name: string
          squad_number: number
          team_id: string
          team_name: string
        }[]
      }
      verify_player_linking_code: {
        Args: { code: string }
        Returns: {
          photo_url: string
          player_id: string
          player_name: string
          squad_number: number
          team_id: string
          team_name: string
        }[]
      }
      works_with_player: { Args: { p_player: string }; Returns: boolean }
      writes_food_guides: { Args: { p_academy: string }; Returns: boolean }
      works_as_staff: { Args: never; Returns: boolean }
    }
    Enums: {
      user_group_tier: "grassroots_junior" | "amateur_professional"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      user_group_tier: ["grassroots_junior", "amateur_professional"],
    },
  },
} as const
