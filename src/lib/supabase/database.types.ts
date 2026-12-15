
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "contact_preferences": {
                  Row: {
                    "consent_version": string | null,"email_consent_at": string | null,"email_verified_at": string | null,"notification_email": string | null,"preferred_channel": Database["public"]['Enums']["notification_channel"],"updated_at": string,"user_id": string,"whatsapp_consent_at": string | null,"whatsapp_number": string | null,"whatsapp_verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_version"?: string | null,"email_consent_at"?: string | null,"email_verified_at"?: string | null,"notification_email"?: string | null,"preferred_channel"?: Database["public"]['Enums']["notification_channel"],"updated_at"?: string,"user_id": string,"whatsapp_consent_at"?: string | null,"whatsapp_number"?: string | null,"whatsapp_verified_at"?: string | null
                  }
                  Update: {
                    "consent_version"?: string | null,"email_consent_at"?: string | null,"email_verified_at"?: string | null,"notification_email"?: string | null,"preferred_channel"?: Database["public"]['Enums']["notification_channel"],"updated_at"?: string,"user_id"?: string,"whatsapp_consent_at"?: string | null,"whatsapp_number"?: string | null,"whatsapp_verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_members": {
                  Row: {
                    "accepted_at": string,"approval_status": Database["public"]['Enums']["approval_status"],"approved_at": string | null,"created_at": string,"display_name": string | null,"event_id": string,"gifting_epoch": number,"id": string,"invitation_id": string | null,"is_organiser": boolean,"is_participant": boolean,"joined_at": string,"membership_status": Database["public"]['Enums']["membership_status"],"registration_history": NonNullable<Json>,"removal_reason": string | null,"removed_at": string | null,"updated_at": string,"user_id": string,"version": number,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"approval_status"?: Database["public"]['Enums']["approval_status"],"approved_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"event_id": string,"gifting_epoch"?: number,"id"?: string,"invitation_id"?: string | null,"is_organiser"?: boolean,"is_participant"?: boolean,"joined_at"?: string,"membership_status"?: Database["public"]['Enums']["membership_status"],"registration_history"?: NonNullable<Json>,"removal_reason"?: string | null,"removed_at"?: string | null,"updated_at"?: string,"user_id": string,"version"?: number,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string,"approval_status"?: Database["public"]['Enums']["approval_status"],"approved_at"?: string | null,"created_at"?: string,"display_name"?: string | null,"event_id"?: string,"gifting_epoch"?: number,"id"?: string,"invitation_id"?: string | null,"is_organiser"?: boolean,"is_participant"?: boolean,"joined_at"?: string,"membership_status"?: Database["public"]['Enums']["membership_status"],"registration_history"?: NonNullable<Json>,"removal_reason"?: string | null,"removed_at"?: string | null,"updated_at"?: string,"user_id"?: string,"version"?: number,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_members_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_members_invitation_same_event"
      columns: ["event_id","invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["event_id","id"]
    },{
      foreignKeyName: "event_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "active_draw_id": string | null,"anonymous_chat_enabled": boolean,"archived_at": string | null,"budget_max": number | null,"budget_min": number | null,"budget_type": Database["public"]['Enums']["budget_type"],"cancellation_reason": string | null,"cancelled_at": string | null,"cover_image_path": string | null,"created_at": string,"creation_key": string,"creation_request_hash": string,"currency": string | null,"description": string | null,"exchange_at": string | null,"exchange_date": string | null,"exchange_time": string | null,"exchange_type": Database["public"]['Enums']["exchange_type"] | null,"first_draw_at": string | null,"first_draw_id": string | null,"id": string,"identity_reveal_enabled": boolean,"identity_revealed_at": string | null,"instructions": string | null,"location": string | null,"management_receipt": Json | null,"name": string | null,"organiser_id": string,"organiser_participates": boolean,"participant_limit": number,"published_at": string | null,"registration_deadline": string | null,"registration_mode": Database["public"]['Enums']["registration_mode"],"status": Database["public"]['Enums']["event_status"],"theme": Database["public"]['Enums']["event_theme"],"timezone": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active_draw_id"?: string | null,"anonymous_chat_enabled"?: boolean,"archived_at"?: string | null,"budget_max"?: number | null,"budget_min"?: number | null,"budget_type"?: Database["public"]['Enums']["budget_type"],"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"creation_key": string,"creation_request_hash": string,"currency"?: string | null,"description"?: string | null,"exchange_at"?: string | null,"exchange_date"?: string | null,"exchange_time"?: string | null,"exchange_type"?: Database["public"]['Enums']["exchange_type"] | null,"first_draw_at"?: string | null,"first_draw_id"?: string | null,"id"?: string,"identity_reveal_enabled"?: boolean,"identity_revealed_at"?: string | null,"instructions"?: string | null,"location"?: string | null,"management_receipt"?: Json | null,"name"?: string | null,"organiser_id": string,"organiser_participates"?: boolean,"participant_limit"?: number,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_mode"?: Database["public"]['Enums']["registration_mode"],"status"?: Database["public"]['Enums']["event_status"],"theme"?: Database["public"]['Enums']["event_theme"],"timezone"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "active_draw_id"?: string | null,"anonymous_chat_enabled"?: boolean,"archived_at"?: string | null,"budget_max"?: number | null,"budget_min"?: number | null,"budget_type"?: Database["public"]['Enums']["budget_type"],"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"creation_key"?: string,"creation_request_hash"?: string,"currency"?: string | null,"description"?: string | null,"exchange_at"?: string | null,"exchange_date"?: string | null,"exchange_time"?: string | null,"exchange_type"?: Database["public"]['Enums']["exchange_type"] | null,"first_draw_at"?: string | null,"first_draw_id"?: string | null,"id"?: string,"identity_reveal_enabled"?: boolean,"identity_revealed_at"?: string | null,"instructions"?: string | null,"location"?: string | null,"management_receipt"?: Json | null,"name"?: string | null,"organiser_id"?: string,"organiser_participates"?: boolean,"participant_limit"?: number,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_mode"?: Database["public"]['Enums']["registration_mode"],"status"?: Database["public"]['Enums']["event_status"],"theme"?: Database["public"]['Enums']["event_theme"],"timezone"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_organiser_id_fkey"
      columns: ["organiser_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gift_profiles": {
                  Row: {
                    "clothing_size": string | null,"completed_at": string | null,"confirmed_epoch": number | null,"created_at": string,"event_id": string,"favourite_brands": string | null,"favourite_colours": (string)[],"gift_preference_mode": Database["public"]['Enums']["gift_preference_mode"] | null,"gift_restrictions": string | null,"gifts_to_avoid": string | null,"hobbies": string | null,"id": string,"member_id": string,"personal_note": string | null,"save_receipt": Json | null,"shoe_size": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clothing_size"?: string | null,"completed_at"?: string | null,"confirmed_epoch"?: number | null,"created_at"?: string,"event_id": string,"favourite_brands"?: string | null,"favourite_colours"?: (string)[],"gift_preference_mode"?: Database["public"]['Enums']["gift_preference_mode"] | null,"gift_restrictions"?: string | null,"gifts_to_avoid"?: string | null,"hobbies"?: string | null,"id"?: string,"member_id": string,"personal_note"?: string | null,"save_receipt"?: Json | null,"shoe_size"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "clothing_size"?: string | null,"completed_at"?: string | null,"confirmed_epoch"?: number | null,"created_at"?: string,"event_id"?: string,"favourite_brands"?: string | null,"favourite_colours"?: (string)[],"gift_preference_mode"?: Database["public"]['Enums']["gift_preference_mode"] | null,"gift_restrictions"?: string | null,"gifts_to_avoid"?: string | null,"hobbies"?: string | null,"id"?: string,"member_id"?: string,"personal_note"?: string | null,"save_receipt"?: Json | null,"shoe_size"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_profiles_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gift_profiles_member_same_event"
      columns: ["event_id","member_id"]
isOneToOne: false
      referencedRelation: "event_members"
      referencedColumns: ["event_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "claimed_at": string | null,"claimed_by": string | null,"created_at": string,"created_by": string,"declined_at": string | null,"delivery_channel": Database["public"]['Enums']["invitation_delivery"],"event_id": string,"expires_at": string,"id": string,"invitation_type": Database["public"]['Enums']["invitation_type"],"invitee_email": string | null,"invitee_name": string | null,"invitee_phone": string | null,"rejoining_from_version": number | null,"rejoining_member_id": string | null,"replaces_invitation_id": string | null,"request_hash": string,"request_id": string,"revoked_at": string | null,"status": Database["public"]['Enums']["invitation_status"],"token_hash": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"created_by": string,"declined_at"?: string | null,"delivery_channel"?: Database["public"]['Enums']["invitation_delivery"],"event_id": string,"expires_at": string,"id"?: string,"invitation_type": Database["public"]['Enums']["invitation_type"],"invitee_email"?: string | null,"invitee_name"?: string | null,"invitee_phone"?: string | null,"rejoining_from_version"?: number | null,"rejoining_member_id"?: string | null,"replaces_invitation_id"?: string | null,"request_hash": string,"request_id": string,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"token_hash": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"created_by"?: string,"declined_at"?: string | null,"delivery_channel"?: Database["public"]['Enums']["invitation_delivery"],"event_id"?: string,"expires_at"?: string,"id"?: string,"invitation_type"?: Database["public"]['Enums']["invitation_type"],"invitee_email"?: string | null,"invitee_name"?: string | null,"invitee_phone"?: string | null,"rejoining_from_version"?: number | null,"rejoining_member_id"?: string | null,"replaces_invitation_id"?: string | null,"request_hash"?: string,"request_id"?: string,"revoked_at"?: string | null,"status"?: Database["public"]['Enums']["invitation_status"],"token_hash"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_claimed_by_fkey"
      columns: ["claimed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_event_id_replaces_invitation_id_fkey"
      columns: ["event_id","replaces_invitation_id"]
isOneToOne: true
      referencedRelation: "invitations"
      referencedColumns: ["event_id","id"]
    },{
      foreignKeyName: "invitations_rejoining_member"
      columns: ["event_id","rejoining_member_id"]
isOneToOne: false
      referencedRelation: "event_members"
      referencedColumns: ["event_id","id"]
    }
                  ]
                },"join_requests": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"internal_note": string | null,"invitation_id": string,"member_id": string,"registration_round": number,"requested_at": string,"resolution_source": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["join_request_status"],"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"internal_note"?: string | null,"invitation_id": string,"member_id": string,"registration_round"?: number,"requested_at"?: string,"resolution_source"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["join_request_status"],"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"internal_note"?: string | null,"invitation_id"?: string,"member_id"?: string,"registration_round"?: number,"requested_at"?: string,"resolution_source"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["join_request_status"],"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "join_requests_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_event_id_invitation_id_fkey"
      columns: ["event_id","invitation_id"]
isOneToOne: false
      referencedRelation: "invitations"
      referencedColumns: ["event_id","id"]
    },{
      foreignKeyName: "join_requests_event_id_member_id_fkey"
      columns: ["event_id","member_id"]
isOneToOne: false
      referencedRelation: "event_members"
      referencedColumns: ["event_id","id"]
    },{
      foreignKeyName: "join_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_status": Database["public"]['Enums']["account_status"],"avatar_path": string | null,"created_at": string,"full_name": string | null,"id": string,"preferred_locale": string,"theme_preference": Database["public"]['Enums']["theme_preference"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"preferred_locale"?: string,"theme_preference"?: Database["public"]['Enums']["theme_preference"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_status"?: Database["public"]['Enums']["account_status"],"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"preferred_locale"?: string,"theme_preference"?: Database["public"]['Enums']["theme_preference"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"wishlist_items": {
                  Row: {
                    "created_at": string,"description": string | null,"display_order": number,"gift_profile_id": string,"id": string,"item_name": string,"product_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"display_order": number,"gift_profile_id": string,"id"?: string,"item_name": string,"product_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"display_order"?: number,"gift_profile_id"?: string,"id"?: string,"item_name"?: string,"product_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlist_items_gift_profile_id_fkey"
      columns: ["gift_profile_id"]
isOneToOne: false
      referencedRelation: "gift_profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_event_invitation":
{ Args: { "p_display_name": string,"p_expected_version": number,"p_token": string }; Returns: Json
                           },
"accept_member_rejoining":
{ Args: { "p_display_name": string,"p_expected_event_version": number,"p_expected_version": number,"p_invitation_id": string }; Returns: Json
                           },
"acknowledge_conversation_read":
{ Args: { "p_conversation_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string,"p_position": string }; Returns: Json
                           },
"arm_assignment_disclosure":
{ Args: { "p_key_id": string,"p_mac": string,"p_payload": string }; Returns: Json
                           },
"assignment_disclosure_challenge":
{ Args: { "p_challenge_id": string,"p_event_id": string }; Returns: Json
                           },
"authorise_member_rejoining":
{ Args: { "p_expected_event_version": number,"p_expected_version": number,"p_expiry_days"?: number,"p_member_id": string,"p_request_id": string }; Returns: Json
                           },
"authorize_assignment_disclosure":
{ Args: { "p_key_id": string,"p_mac": string,"p_payload": string }; Returns: Json
                           },
"cancel_assignment_disclosure":
{ Args: { "p_challenge_id": string,"p_event_id": string }; Returns: Json
                           },
"change_matching_exclusions":
{ Args: { "p_action": string,"p_event_id": string,"p_expected_version": number,"p_giver_member_id": string,"p_mutual": boolean,"p_recipient_member_id": string }; Returns: Json
                           },
"commit_initial_draw":
{ Args: { "p_key_id": string,"p_mac": string,"p_payload": string }; Returns: Json
                           },
"conversation_messages":
{ Args: { "p_after"?: string,"p_before"?: string,"p_conversation_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string,"p_limit"?: number }; Returns: Json
                           },
"create_draft_event":
{ Args: { "p_config"?: Json,"p_creation_key": string }; Returns: {
              "event_id": string,"organiser_membership_id": string,"status": Database["public"]['Enums']["event_status"],"version": number
            }[]
                           },
"decline_event_invitation":
{ Args: { "p_token": string }; Returns: Json
                           },
"disclose_event_assignments":
{ Args: { "p_authorization_id": string,"p_confirmed": boolean,"p_event_id": string }; Returns: Json
                           },
"event_draw_readiness":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"event_gifting_completion":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"event_invitations":
{ Args: { "p_event_id": string,"p_request_id"?: string }; Returns: Json
                           },
"event_join_requests":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"event_matching_configuration":
{ Args: { "p_after"?: string,"p_event_id": string }; Returns: Json
                           },
"event_members_for_organiser":
{ Args: { "p_event_id": string }; Returns: {
              "accepted_at": string,
"approval_status": Database["public"]['Enums']["approval_status"],
"approved_at": string | null,
"created_at": string,
"display_name": string | null,
"event_id": string,
"gifting_epoch": number,
"id": string,
"invitation_id": string | null,
"is_organiser": boolean,
"is_participant": boolean,
"joined_at": string,
"membership_status": Database["public"]['Enums']["membership_status"],
"registration_history": NonNullable<Json>,
"removal_reason": string | null,
"removed_at": string | null,
"updated_at": string,
"user_id": string,
"version": number,
"withdrawn_at": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "event_members"
        isOneToOne: false
        isSetofReturn: true
      } },
"event_members_safe":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"event_workspace":
{ Args: { "p_event_id"?: string }; Returns: Json
                           },
"initial_draw_receipt":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"invitation_registration_context":
{ Args: { "p_token": string }; Returns: Json
                           },
"issue_event_invitation":
{ Args: { "p_config": Json,"p_event_id": string,"p_expected_version": number,"p_invitation_version"?: number,"p_replaces_id"?: string,"p_request_id": string }; Returns: Json
                           },
"manage_event_registration":
{ Args: { "p_action": string,"p_event_id": string,"p_expected_version": number,"p_reason"?: string }; Returns: Json
                           },
"membership_management":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"my_assignment_availability":
{ Args: { "p_event_id": string,"p_expected_epoch"?: string,"p_expected_member"?: string,"p_include_recipient"?: boolean }; Returns: Json
                           },
"my_event_conversations":
{ Args: { "p_event_id": string,"p_expected_context"?: string,"p_expected_epoch": string,"p_expected_member": string }; Returns: Json
                           },
"my_event_summaries":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_gift_profile":
{ Args: { "p_event_id": string }; Returns: Json
                           },
"my_recipient_profile":
{ Args: { "p_event_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string }; Returns: Json
                           },
"owned_event_summaries":
{ Args: { "p_event_id"?: string }; Returns: Json
                           },
"participant_workspace":
{ Args: { "p_event_id"?: string }; Returns: Json
                           },
"prepare_initial_draw":
{ Args: { "p_confirmed": boolean,"p_event_id": string,"p_expected_version": number,"p_request_id": string }; Returns: Json
                           },
"preview_invitation":
{ Args: { "p_token_hash": string }; Returns: Json
                           },
"publish_draft_event":
{ Args: { "p_event_id": string,"p_expected_version": number }; Returns: Json
                           },
"remove_event_participant":
{ Args: { "p_expected_event_version": number,"p_expected_version": number,"p_member_id": string,"p_reason": string }; Returns: Json
                           },
"report_conversation_message":
{ Args: { "p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string,"p_explanation"?: string,"p_message_id": string,"p_reason": string }; Returns: Json
                           },
"request_assignment_disclosure":
{ Args: { "p_confirmed": boolean,"p_event_id": string }; Returns: Json
                           },
"reveal_my_assignment":
{ Args: { "p_event_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string }; Returns: Json
                           },
"review_join_request":
{ Args: { "p_decision": string,"p_expected_event_version": number,"p_expected_version": number,"p_note"?: string,"p_request_id": string }; Returns: Json
                           },
"revoke_event_invitation":
{ Args: { "p_expected_version": number,"p_invitation_id": string }; Returns: Json
                           },
"save_my_event_name":
{ Args: { "p_display_name": string,"p_event_id": string,"p_expected_event_version": number,"p_expected_version": number }; Returns: Json
                           },
"save_my_gift_profile":
{ Args: { "p_complete"?: boolean,"p_config": Json,"p_discard_wishlist"?: boolean,"p_event_id": string,"p_expected_event_version": number,"p_expected_version": number,"p_request_id": string }; Returns: Json
                           },
"send_conversation_message":
{ Args: { "p_client_message_id": string,"p_content": string,"p_conversation_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string }; Returns: Json
                           },
"send_my_event_message":
{ Args: { "p_client_message_id": string,"p_content": string,"p_event_id": string,"p_expected_context": string,"p_expected_epoch": string,"p_expected_member": string,"p_perspective": string }; Returns: Json
                           },
"update_draft_event":
{ Args: { "p_event_id": string,"p_expected_version": number,"p_patch": Json }; Returns: Json
                           },
"update_published_event":
{ Args: { "p_event_id": string,"p_expected_version": number,"p_patch": Json }; Returns: Json
                           },
"withdraw_event_membership":
{ Args: { "p_expected_event_version": number,"p_expected_version": number,"p_member_id": string }; Returns: Json
                           }
          }
          Enums: {
            "account_status": "active"|"suspended"|"deletion_pending","approval_status": "not_required"|"pending"|"approved"|"rejected","budget_type": "fixed"|"range"|"maximum"|"none","event_status": "draft"|"registration_open"|"registration_closed"|"draw_completed"|"exchange_in_progress"|"completed"|"archived"|"cancelled","event_theme": "christmas"|"classic","exchange_type": "physical"|"virtual","gift_preference_mode": "wishlist"|"surprise","invitation_delivery": "copy"|"manual_whatsapp"|"manual_email","invitation_status": "active"|"revoked"|"expired"|"claimed"|"declined","invitation_type": "general"|"individual","join_request_status": "pending"|"approved"|"rejected"|"withdrawn","membership_status": "accepted"|"withdrawn"|"removed","notification_channel": "whatsapp"|"email"|"in_app","registration_mode": "open"|"approval_required","theme_preference": "system"|"light"|"dark"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "account_status": ["active", "suspended", "deletion_pending"],"approval_status": ["not_required", "pending", "approved", "rejected"],"budget_type": ["fixed", "range", "maximum", "none"],"event_status": ["draft", "registration_open", "registration_closed", "draw_completed", "exchange_in_progress", "completed", "archived", "cancelled"],"event_theme": ["christmas", "classic"],"exchange_type": ["physical", "virtual"],"gift_preference_mode": ["wishlist", "surprise"],"invitation_delivery": ["copy", "manual_whatsapp", "manual_email"],"invitation_status": ["active", "revoked", "expired", "claimed", "declined"],"invitation_type": ["general", "individual"],"join_request_status": ["pending", "approved", "rejected", "withdrawn"],"membership_status": ["accepted", "withdrawn", "removed"],"notification_channel": ["whatsapp", "email", "in_app"],"registration_mode": ["open", "approval_required"],"theme_preference": ["system", "light", "dark"]
          }
        }
} as const
