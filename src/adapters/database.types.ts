export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      casino_config: {
        Row: {
          id: number;
          initial_chips: number;
          roulette_variant: string;
          session_id: string;
          table_limit: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: number;
          initial_chips?: number;
          roulette_variant?: string;
          session_id?: string;
          table_limit?: number;
          updated_at?: string;
        };
        Update: {
          id?: number;
          initial_chips?: number;
          roulette_variant?: string;
          session_id?: string;
          table_limit?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      casino_secrets: {
        Row: {
          host_pin_hash: string;
          id: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          host_pin_hash: string;
          id?: number;
          updated_at?: string;
        };
        Update: {
          host_pin_hash?: string;
          id?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      crash_private: {
        Row: {
          deadline: string;
          point: number;
          round_id: string;
        };
        ComputedFields: never;
        Insert: {
          deadline: string;
          point: number;
          round_id: string;
        };
        Update: {
          deadline?: string;
          point?: number;
          round_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'crash_private_round_id_fkey';
            columns: ['round_id'];
            isOneToOne: true;
            referencedRelation: 'group_rounds';
            referencedColumns: ['id'];
          },
        ];
      };
      game_rounds: {
        Row: {
          created_at: string;
          game_type: string;
          group_round_id: string | null;
          house_edge: number;
          id: string;
          mode: string;
          net_profit: number;
          outcome_summary: NonNullable<Json>;
          payout: number;
          player_id: string;
          player_nickname: string;
          session_id: string;
          theoretical_ev: number;
          wager: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          game_type: string;
          group_round_id?: string | null;
          house_edge: number;
          id?: string;
          mode: string;
          net_profit: number;
          outcome_summary?: NonNullable<Json>;
          payout: number;
          player_id: string;
          player_nickname: string;
          session_id: string;
          theoretical_ev: number;
          wager: number;
        };
        Update: {
          created_at?: string;
          game_type?: string;
          group_round_id?: string | null;
          house_edge?: number;
          id?: string;
          mode?: string;
          net_profit?: number;
          outcome_summary?: NonNullable<Json>;
          payout?: number;
          player_id?: string;
          player_nickname?: string;
          session_id?: string;
          theoretical_ev?: number;
          wager?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'game_rounds_group_round_id_fkey';
            columns: ['group_round_id'];
            isOneToOne: false;
            referencedRelation: 'group_rounds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'game_rounds_player_id_fkey';
            columns: ['player_id'];
            isOneToOne: false;
            referencedRelation: 'players';
            referencedColumns: ['id'];
          },
        ];
      };
      group_bets: {
        Row: {
          bet_payload: NonNullable<Json>;
          cashout_multiplier: number | null;
          created_at: string;
          group_round_id: string;
          id: string;
          payout: number;
          player_id: string;
          player_nickname: string;
          settled: boolean;
          wager: number;
        };
        ComputedFields: never;
        Insert: {
          bet_payload?: NonNullable<Json>;
          cashout_multiplier?: number | null;
          created_at?: string;
          group_round_id: string;
          id?: string;
          payout?: number;
          player_id: string;
          player_nickname: string;
          settled?: boolean;
          wager: number;
        };
        Update: {
          bet_payload?: NonNullable<Json>;
          cashout_multiplier?: number | null;
          created_at?: string;
          group_round_id?: string;
          id?: string;
          payout?: number;
          player_id?: string;
          player_nickname?: string;
          settled?: boolean;
          wager?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'group_bets_group_round_id_fkey';
            columns: ['group_round_id'];
            isOneToOne: false;
            referencedRelation: 'group_rounds';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'group_bets_player_id_fkey';
            columns: ['player_id'];
            isOneToOne: false;
            referencedRelation: 'players';
            referencedColumns: ['id'];
          },
        ];
      };
      group_rounds: {
        Row: {
          config: NonNullable<Json>;
          game_type: string;
          id: string;
          result: Json | null;
          session_id: string;
          settled_at: string | null;
          started_at: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          config?: NonNullable<Json>;
          game_type: string;
          id?: string;
          result?: Json | null;
          session_id: string;
          settled_at?: string | null;
          started_at?: string;
          status?: string;
        };
        Update: {
          config?: NonNullable<Json>;
          game_type?: string;
          id?: string;
          result?: Json | null;
          session_id?: string;
          settled_at?: string | null;
          started_at?: string;
          status?: string;
        };
        Relationships: [];
      };
      player_private: {
        Row: {
          key_hash: string;
          pending: Json | null;
          player_id: string;
        };
        ComputedFields: never;
        Insert: {
          key_hash: string;
          pending?: Json | null;
          player_id: string;
        };
        Update: {
          key_hash?: string;
          pending?: Json | null;
          player_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'player_private_player_id_fkey';
            columns: ['player_id'];
            isOneToOne: true;
            referencedRelation: 'players';
            referencedColumns: ['id'];
          },
        ];
      };
      players: {
        Row: {
          balance: number;
          bankrupt_count: number;
          created_at: string;
          id: string;
          is_bankrupt: boolean;
          last_seen_at: string;
          nickname: string;
          peak_balance: number;
          rounds_played: number;
          session_id: string;
          solo_version: number;
          solo_view: Json | null;
          total_ev: number;
          total_granted: number;
          total_wagered: number;
          total_won: number;
        };
        ComputedFields: never;
        Insert: {
          balance?: number;
          bankrupt_count?: number;
          created_at?: string;
          id?: string;
          is_bankrupt?: boolean;
          last_seen_at?: string;
          nickname: string;
          peak_balance?: number;
          rounds_played?: number;
          session_id: string;
          solo_version?: number;
          solo_view?: Json | null;
          total_ev?: number;
          total_granted?: number;
          total_wagered?: number;
          total_won?: number;
        };
        Update: {
          balance?: number;
          bankrupt_count?: number;
          created_at?: string;
          id?: string;
          is_bankrupt?: boolean;
          last_seen_at?: string;
          nickname?: string;
          peak_balance?: number;
          rounds_played?: number;
          session_id?: string;
          solo_version?: number;
          solo_view?: Json | null;
          total_ev?: number;
          total_granted?: number;
          total_wagered?: number;
          total_won?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _assert_host_pin: { Args: { p_pin: string }; Returns: undefined };
      _check_player: { Args: { p_id: string; p_key: string }; Returns: undefined };
      _draw_crash_point: { Args: Record<PropertyKey, never>; Returns: number };
      _settle_group: {
        Args: { p_result: Json; p_round_id: string; p_settlements: Json };
        Returns: Json;
      };
      _settle_solo_crash: {
        Args: {
          p_cashout: number;
          p_debit: number;
          p_player: Omit<
            Database['public']['Tables']['players']['Row'],
            Database['public']['Tables']['players']['ComputedFields']
          >;
          p_point: number;
          p_wager: number;
        };
        Returns: Json;
      };
      apply_solo: {
        Args: {
          p_change: Json;
          p_expect_idle?: boolean;
          p_id: string;
          p_key: string;
          p_version: number;
        };
        Returns: Json;
      };
      cashout_group_crash: {
        Args: {
          p_claimed_at_ms?: number;
          p_group_round_id: string;
          p_key: string;
          p_player_id: string;
        };
        Returns: Json;
      };
      get_casino_snapshot: { Args: Record<PropertyKey, never>; Returns: Json };
      host_cancel_group_round: { Args: { p_pin: string; p_round_id: string }; Returns: undefined };
      host_grant_chips: {
        Args: { p_amount: number; p_pin: string; p_player_id: string };
        Returns: Json;
      };
      host_open_group_round: {
        Args: { p_config?: Json; p_game_type: string; p_pin: string };
        Returns: Json;
      };
      host_reset_session: { Args: { p_pin: string }; Returns: Json };
      host_settle_group_round: {
        Args: { p_pin: string; p_result: Json; p_round_id: string; p_settlements: Json };
        Returns: Json;
      };
      host_transition_group_round: {
        Args: {
          p_config_patch?: Json;
          p_next_status: string;
          p_pin: string;
          p_result?: Json;
          p_round_id: string;
        };
        Returns: Json;
      };
      host_update_config: {
        Args: {
          p_initial_chips?: number;
          p_pin: string;
          p_roulette_variant?: string;
          p_table_limit?: number;
        };
        Returns: Json;
      };
      host_verify_pin: { Args: { p_pin: string }; Returns: boolean };
      join_player: {
        Args: { p_key: string; p_name: string };
        Returns: {
          balance: number;
          bankrupt_count: number;
          created_at: string;
          id: string;
          is_bankrupt: boolean;
          last_seen_at: string;
          nickname: string;
          peak_balance: number;
          rounds_played: number;
          session_id: string;
          solo_version: number;
          solo_view: Json | null;
          total_ev: number;
          total_granted: number;
          total_wagered: number;
          total_won: number;
        };
        SetofOptions: {
          from: '*';
          to: 'players';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      place_group_bet: {
        Args: {
          p_bet_payload?: Json;
          p_group_round_id: string;
          p_key: string;
          p_player_id: string;
          p_wager: number;
        };
        Returns: Json;
      };
      read_solo: { Args: { p_id: string; p_key: string; p_version: number }; Returns: Json };
      settle_due_crash: { Args: { p_id: string }; Returns: Json };
      solo_crash_cashout: {
        Args: { p_claimed_at_ms?: number; p_id: string; p_key: string; p_version: number };
        Returns: Json;
      };
      solo_crash_start: {
        Args: { p_auto?: number; p_id: string; p_key: string; p_version: number; p_wager: number };
        Returns: Json;
      };
      solo_crash_tick: { Args: { p_id: string; p_key: string; p_version: number }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
