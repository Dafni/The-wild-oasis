"use server"; //define server action

import { auth, signIn, signOut } from "./auth";
import { getBookings } from "./data-service";
import { supabase } from "./supabase";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function updateProfile(formData) {
  const session = await auth();
  if (!session) {
    throw new Error("You must be signed in to update your profile.");
  }

  const nationalID = formData.get("nationalID");
  const [nationality, countryFlag] = formData.get("nationality").split("%");

  if (!/^[a-zA-Z0-9]{6,12}$/.test(nationalID)) {
    throw new Error(
      "Invalid national ID. Only letters and numbers are allowed.",
    );
  }

  const updateData = { nationality, countryFlag, nationalID };
  const { data, error } = await supabase
    .from("guests")
    .update(updateData)
    .eq("id", session.user.guestId)
    .select()
    .single();

  if (error) throw new Error("Guest could not be updated.");

  revalidatePath("/account/profile"); // revalidate the profile page to show the updated data,clears the cache
}

export async function createBooking(bookingData, formData) {
  console.log(bookingData);
  const session = await auth();
  if (!session) {
    throw new Error("You must be signed in to create a booking.");
  }

  const newBooking = {
    ...bookingData,
    guestId: session.user.guestId,
    numGuests: Number(formData.get("numGuests")),
    observations: formData.get("observations").slice(0, 1000),
    totalPrice: bookingData.cabinPrice,
    extrasPrice: 0,
    isPaid: false,
    hasBreakfast: false,
    status: "unconfirmed",
  };

  const { error } = await supabase.from("bookings").insert([newBooking]);

  if (error) {
    throw new Error("Booking could not be created");
  }

  revalidatePath(`/cabins/${bookingData.cabinId}`); // revalidate the cabin page to show the new booking,clears the cache
  redirect("/cabins/thankyou");

}

export async function deleteBooking(bookingId) {
  const session = await auth();
  if (!session) {
    throw new Error("You must be signed in to delete a reservation.");
  }
  const guestBookings = await getBookings(session.user.guestId);
  const guestBookingIds = guestBookings.map((booking) => booking.id);

  if (!guestBookingIds.includes(bookingId)) {
    throw new Error("You are not the owner of this reservation.");
  }

  const { error } = await supabase
    .from("bookings")
    .delete()
    .eq("id", bookingId);

  if (error) throw new Error("Reservation could not be deleted.");

  revalidatePath("/account/reservations"); // revalidate the reservations page to show the updated data,clears the cache
}

export async function updateBooking(formData) {
  const bookingId = Number(formData.get("bookingId"));

  // authentication check
  const session = await auth();
  if (!session) {
    throw new Error("You must be signed in to update a booking.");
  }

  // authorization check
  const guestBookings = await getBookings(session.user.guestId);
  const guestBookingIds = guestBookings.map((booking) => booking.id);

  if (!guestBookingIds.includes(bookingId)) {
    throw new Error("You are not allowed to update this booking.");
  }

  // building update data object from formData, we only take the fields that we want to update, and we also do some basic validation and formatting
  const updateData = {
    numGuests: Number(formData.get("numGuests")),
    observations: formData.get("observations").slice(0, 1000),
  };

  // update the booking in the database - MUTATION
  const { error } = await supabase
    .from("bookings")
    .update(updateData)
    .eq("id", bookingId)
    .select()
    .single();
  // handle errors
  if (error) throw new Error("Booking could not be updated");

  // revalidate the edit page to show the updated data,clears the cache
  revalidatePath(`/account/reservations/edit/${bookingId}`);
  revalidatePath("/account/reservations");

  // redirecting
  redirect("/account/reservations");
}

export async function signInAction() {
  await signIn("google", { redirectTo: "/account" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}
